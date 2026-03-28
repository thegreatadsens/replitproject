import { db } from "@workspace/db";
import {
  cartTable, cartItemsTable, productsTable,
  abandonedCartsTable, stockAlertsTable, ordersTable, syncLogsTable, usersTable,
} from "@workspace/db";
import { eq, lt, and, sql, isNull, inArray } from "drizzle-orm";
import { logger } from "./logger";
import { fetchAndStoreExchangeRates } from "./exchange-rates";
import { runSync } from "../routes/admin/sync";
import { sendExpoPushNotification } from "./expo-push";

type SchedulerHandle = { clear: () => void };
const handles: SchedulerHandle[] = [];

function scheduleInterval(ms: number, fn: () => Promise<void>, name: string): SchedulerHandle {
  const id = setInterval(() => {
    fn().catch(err => {
      const message = err instanceof Error ? err.message : String(err);
      logger.error({ err: message, job: name }, "Scheduled job failed");
    });
  }, ms);
  return { clear: () => clearInterval(id) };
}

async function detectAbandonedCarts(): Promise<void> {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const staleCarts = await db
    .select({ cartId: cartTable.id, userId: cartTable.userId, updatedAt: cartTable.updatedAt })
    .from(cartTable)
    .where(lt(cartTable.updatedAt, cutoff));

  let detected = 0;
  for (const cart of staleCarts) {
    const items = await db
      .select({ productId: cartItemsTable.productId, quantity: cartItemsTable.quantity, price: cartItemsTable.price })
      .from(cartItemsTable)
      .where(eq(cartItemsTable.cartId, cart.cartId));

    if (items.length === 0) continue;

    const existing = await db
      .select({ id: abandonedCartsTable.id })
      .from(abandonedCartsTable)
      .where(and(eq(abandonedCartsTable.userId, cart.userId), isNull(abandonedCartsTable.recoveredAt)))
      .limit(1);

    const totalValue = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const cartItems = items.map(i => ({
      productId: i.productId, title: "", price: i.price, quantity: i.quantity, imageUrl: null,
    }));

    if (existing.length === 0) {
      await db.insert(abandonedCartsTable).values({ userId: cart.userId, items: cartItems, totalValue });
      detected++;

      // Send push notification to user if they have a push token
      const [user] = await db.select({ pushToken: usersTable.pushToken, name: usersTable.name })
        .from(usersTable).where(eq(usersTable.id, cart.userId)).limit(1);
      if (user?.pushToken) {
        void sendExpoPushNotification([{
          to: user.pushToken,
          title: "You left something behind! 🛒",
          body: `Your cart has items waiting. Complete your order before they sell out!`,
          data: { screen: "cart" },
          sound: "default",
        }]);
      }
    } else {
      await db.update(abandonedCartsTable).set({ items: cartItems, totalValue })
        .where(eq(abandonedCartsTable.id, existing[0].id));
    }
  }
  logger.info({ checked: staleCarts.length, detected }, "Abandoned cart detection complete");
}

async function checkStockAlerts(): Promise<void> {
  const threshold = 5;
  const lowStockProducts = await db
    .select({ id: productsTable.id, stockQty: productsTable.stockQty, title: productsTable.title })
    .from(productsTable)
    .where(and(eq(productsTable.isVisible, true), sql`${productsTable.stockQty} < ${threshold}`));

  let created = 0;
  for (const product of lowStockProducts) {
    const alertType = product.stockQty === 0 ? "out_of_stock" : "low_stock";
    const existing = await db
      .select({ id: stockAlertsTable.id })
      .from(stockAlertsTable)
      .where(and(
        eq(stockAlertsTable.productId, product.id),
        eq(stockAlertsTable.alertType, alertType),
        eq(stockAlertsTable.isResolved, false),
      ))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(stockAlertsTable).values({
        productId: product.id, alertType, threshold, currentStock: product.stockQty ?? 0,
      });
      logger.warn({ productId: product.id, title: product.title, stockQty: product.stockQty, alertType }, "Stock alert created");
      created++;
    }
  }
  logger.info({ scanned: lowStockProducts.length, created }, "Stock alert check complete");
}

interface WpConfig {
  siteUrl?: string;
  consumerKey?: string;
  consumerSecret?: string;
}

interface WpOrderTracking {
  tracking_number?: string;
  tracking_provider?: string;
}

async function pullSupplierTracking(): Promise<void> {
  const { remoteConfigTable } = await import("@workspace/db");

  const [raw] = await db.select().from(remoteConfigTable).where(eq(remoteConfigTable.key, "wordpress")).limit(1);
  if (!raw) return;
  const wpConfig = JSON.parse(raw.value) as WpConfig;
  if (!wpConfig?.siteUrl || !wpConfig?.consumerKey) return;

  const shippedOrders = await db
    .select({ id: ordersTable.id, woocommerceId: ordersTable.woocommerceOrderId })
    .from(ordersTable)
    .where(and(
      eq(ordersTable.type, "dropship"),
      inArray(ordersTable.status, ["placed", "processing", "shipped"]),
    ))
    .limit(50);

  if (shippedOrders.length === 0) return;

  let updated = 0;
  let errors = 0;

  for (const order of shippedOrders) {
    if (!order.woocommerceId) continue;
    try {
      const url = `${wpConfig.siteUrl}/wp-json/wc/v3/orders/${order.woocommerceId}`;
      const credentials = Buffer.from(`${wpConfig.consumerKey}:${wpConfig.consumerSecret ?? ""}`).toString("base64");
      const response = await fetch(url, {
        headers: { Authorization: `Basic ${credentials}` },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) continue;

      const wpOrder = (await response.json()) as { status?: string; meta_data?: WpOrderTracking[] };
      const rawStatus = (wpOrder.status ?? "").toLowerCase();

      // Map WP status to canonical order status enum; branded label applied at response layer
      const SUPPLIER_TO_CANONICAL: Record<string, string> = {
        pending: "placed", processing: "processing", "on-hold": "processing",
        completed: "delivered", shipped: "shipped", cancelled: "cancelled", refunded: "cancelled",
      };
      const canonicalStatus = SUPPLIER_TO_CANONICAL[rawStatus] ?? "processing";

      const metaTracking = wpOrder.meta_data?.find(
        (m): m is WpOrderTracking & { tracking_number: string } => Boolean((m as { tracking_number?: string }).tracking_number)
      );
      const trackingNumber = (metaTracking as { tracking_number?: string } | undefined)?.tracking_number;

      const updates: Partial<typeof ordersTable.$inferInsert> = { status: canonicalStatus };
      if (trackingNumber) updates.trackingNumber = trackingNumber;

      await db.update(ordersTable).set(updates).where(eq(ordersTable.id, order.id));
      updated++;
    } catch {
      errors++;
    }
  }

  await db.insert(syncLogsTable).values({
    type: "tracking",
    status: errors > 0 ? "error" : "success",
    message: `Pulled tracking for ${updated}/${shippedOrders.length} dropship orders`,
    productsUpdated: updated,
    errorsCount: errors,
  });

  logger.info({ updated, errors, total: shippedOrders.length }, "Supplier tracking pull complete");
}

async function runScheduledWpSync(): Promise<void> {
  const { remoteConfigTable } = await import("@workspace/db");
  const [raw] = await db.select().from(remoteConfigTable).where(eq(remoteConfigTable.key, "wordpress")).limit(1);
  if (!raw) return;
  const config = JSON.parse(raw.value) as WpConfig & { syncIntervalHours?: number };
  if (!config.siteUrl) return;
  await runSync();
}

export function startScheduler(): void {
  fetchAndStoreExchangeRates().catch(err => {
    logger.warn({ err: err instanceof Error ? err.message : err }, "Initial exchange rate fetch failed");
  });

  handles.push(scheduleInterval(24 * 60 * 60 * 1000, fetchAndStoreExchangeRates, "exchange-rates"));
  handles.push(scheduleInterval(60 * 60 * 1000, detectAbandonedCarts, "abandoned-carts"));
  handles.push(scheduleInterval(30 * 60 * 1000, pullSupplierTracking, "supplier-tracking"));
  handles.push(scheduleInterval(60 * 60 * 1000, checkStockAlerts, "stock-alerts"));
  handles.push(scheduleInterval(6 * 60 * 60 * 1000, runScheduledWpSync, "wp-sync"));

  logger.info("Scheduler started: exchange-rates(24h), abandoned-carts(1h/24h-cutoff), supplier-tracking(30m), stock-alerts(1h), wp-sync(6h)");
}

export function stopScheduler(): void {
  for (const h of handles) h.clear();
  handles.length = 0;
}
