import { db } from "@workspace/db";
import {
  cartTable, cartItemsTable, productsTable,
  abandonedCartsTable, stockAlertsTable, ordersTable, syncLogsTable, usersTable,
  wishlistTable, remoteConfigTable,
} from "@workspace/db";
import { eq, lt, and, sql, isNull, inArray, isNotNull } from "drizzle-orm";
import { logger } from "./logger";
import { fetchAndStoreExchangeRates } from "./exchange-rates";
import { runSync } from "../routes/admin/sync";
import { pushToUser } from "./push-helper";

const STATUS_LABELS: Record<string, Record<string, string>> = {
  en: {
    processing: "Your order is being processed",
    shipped: "Your order has been shipped! 📦",
    delivered: "Your order has been delivered! 🎉",
    cancelled: "Your order has been cancelled",
  },
  ur: {
    processing: "آپ کا آرڈر پروسیس ہو رہا ہے",
    shipped: "آپ کا آرڈر بھیج دیا گیا! 📦",
    delivered: "آپ کا آرڈر پہنچ گیا! 🎉",
    cancelled: "آپ کا آرڈر منسوخ کر دیا گیا",
  },
  ar: {
    processing: "يتم الآن معالجة طلبك",
    shipped: "تم شحن طلبك! 📦",
    delivered: "تم تسليم طلبك! 🎉",
    cancelled: "تم إلغاء طلبك",
  },
};

const COUNTRY_TO_LANG: Record<string, string> = {
  PK: "ur",
  SA: "ar",
  AE: "ar",
  QA: "ar",
  KW: "ar",
  BH: "ar",
  OM: "ar",
};

function getStatusLabel(country: string | null, status: string): string | undefined {
  const lang = country ? (COUNTRY_TO_LANG[country.toUpperCase()] ?? "en") : "en";
  return STATUS_LABELS[lang]?.[status] ?? STATUS_LABELS["en"]?.[status];
}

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

interface AutomationConfig {
  abandonedCartPush: boolean;
  wishlistPriceDrop: boolean;
  reviewRequest: boolean;
  supplierTrackingPush: boolean;
}

async function getAutomationConfig(): Promise<AutomationConfig> {
  const defaults: AutomationConfig = {
    abandonedCartPush: true,
    wishlistPriceDrop: true,
    reviewRequest: true,
    supplierTrackingPush: true,
  };
  try {
    const [raw] = await db
      .select()
      .from(remoteConfigTable)
      .where(eq(remoteConfigTable.key, "automation"))
      .limit(1);
    if (!raw) return defaults;
    return { ...defaults, ...(JSON.parse(raw.value) as Partial<AutomationConfig>) };
  } catch {
    return defaults;
  }
}

async function detectAbandonedCarts(): Promise<void> {
  const config = await getAutomationConfig();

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

      if (config.abandonedCartPush) {
        void pushToUser(
          cart.userId,
          "You left something behind! 🛒",
          "Your cart has items waiting. Complete your order before they sell out!",
          { screen: "cart" },
        );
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
  const [raw] = await db.select().from(remoteConfigTable).where(eq(remoteConfigTable.key, "wordpress")).limit(1);
  if (!raw) return;
  const wpConfig = JSON.parse(raw.value) as WpConfig;
  if (!wpConfig?.siteUrl || !wpConfig?.consumerKey) return;

  const config = await getAutomationConfig();

  const shippedOrders = await db
    .select({ id: ordersTable.id, userId: ordersTable.userId, status: ordersTable.status, woocommerceId: ordersTable.woocommerceOrderId })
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
      if (canonicalStatus === "delivered" && order.status !== "delivered") {
        updates.deliveredAt = new Date();
      }

      await db.update(ordersTable).set(updates).where(eq(ordersTable.id, order.id));
      updated++;

      if (config.supplierTrackingPush && canonicalStatus !== order.status) {
        const [user] = await db
          .select({ country: usersTable.country })
          .from(usersTable)
          .where(eq(usersTable.id, order.userId))
          .limit(1);
        const pushBody = getStatusLabel(user?.country ?? null, canonicalStatus);
        if (pushBody) {
          void pushToUser(order.userId, `Order #${order.id} Update`, pushBody, {
            screen: "order",
            orderId: String(order.id),
          });
        }
      }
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
  const [raw] = await db.select().from(remoteConfigTable).where(eq(remoteConfigTable.key, "wordpress")).limit(1);
  if (!raw) return;
  const config = JSON.parse(raw.value) as WpConfig & { syncIntervalHours?: number };
  if (!config.siteUrl) return;
  await runSync();
}

async function checkWishlistPriceDrops(): Promise<void> {
  const config = await getAutomationConfig();
  if (!config.wishlistPriceDrop) return;

  const DROP_THRESHOLD = 0.10;
  const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

  const wishlistItems = await db
    .select({
      id: wishlistTable.id,
      userId: wishlistTable.userId,
      productId: wishlistTable.productId,
      priceSnapshot: wishlistTable.priceSnapshot,
      priceDropNotifiedAt: wishlistTable.priceDropNotifiedAt,
    })
    .from(wishlistTable)
    .where(isNotNull(wishlistTable.priceSnapshot));

  let notified = 0;
  let updated = 0;

  for (const item of wishlistItems) {
    if (item.priceSnapshot === null) continue;

    const [product] = await db
      .select({ title: productsTable.title, price: productsTable.price, salePrice: productsTable.salePrice, isVisible: productsTable.isVisible })
      .from(productsTable)
      .where(eq(productsTable.id, item.productId))
      .limit(1);

    if (!product || !product.isVisible) continue;

    const currentEffectivePrice = product.salePrice ?? product.price;

    const cooldownCutoff = new Date(Date.now() - COOLDOWN_MS);
    const inCooldown = item.priceDropNotifiedAt && item.priceDropNotifiedAt > cooldownCutoff;

    if (!inCooldown) {
      const dropRatio = (item.priceSnapshot - currentEffectivePrice) / item.priceSnapshot;
      if (dropRatio >= DROP_THRESHOLD) {
        const savePct = Math.round(dropRatio * 100);
        void pushToUser(
          item.userId,
          "Price Drop on Your Wishlist! 🏷️",
          `${product.title.slice(0, 50)} dropped ${savePct}% since yesterday. Grab it now!`,
          { screen: "product", productId: String(item.productId) },
        );
        await db.update(wishlistTable)
          .set({ priceDropNotifiedAt: new Date(), priceSnapshot: currentEffectivePrice })
          .where(eq(wishlistTable.id, item.id));
        notified++;
        updated++;
        continue;
      }
    }

    await db.update(wishlistTable)
      .set({ priceSnapshot: currentEffectivePrice })
      .where(eq(wishlistTable.id, item.id));
    updated++;
  }

  logger.info({ checked: wishlistItems.length, notified, updated }, "Wishlist price-drop check complete");
}

async function sendReviewRequests(): Promise<void> {
  const config = await getAutomationConfig();
  if (!config.reviewRequest) return;

  const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
  const cutoff = new Date(Date.now() - TWO_DAYS_MS);

  const deliveredOrders = await db
    .select({ id: ordersTable.id, userId: ordersTable.userId })
    .from(ordersTable)
    .where(and(
      eq(ordersTable.status, "delivered"),
      isNull(ordersTable.reviewRequestSentAt),
      isNotNull(ordersTable.deliveredAt),
      lt(ordersTable.deliveredAt, cutoff),
    ))
    .limit(50);

  let sent = 0;
  for (const order of deliveredOrders) {
    void pushToUser(
      order.userId,
      "How was your order? ⭐",
      `Share your experience with order #${order.id} and help other shoppers!`,
      { screen: "order", orderId: String(order.id) },
    );

    await db.update(ordersTable)
      .set({ reviewRequestSentAt: new Date() })
      .where(eq(ordersTable.id, order.id));

    sent++;
  }

  logger.info({ sent }, "Review request push complete");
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
  handles.push(scheduleInterval(24 * 60 * 60 * 1000, checkWishlistPriceDrops, "wishlist-price-drop"));
  handles.push(scheduleInterval(6 * 60 * 60 * 1000, sendReviewRequests, "review-requests"));

  logger.info("Scheduler started: exchange-rates(24h), abandoned-carts(1h), supplier-tracking(30m), stock-alerts(1h), wp-sync(6h), wishlist-price-drop(24h), review-requests(6h)");
}

export function stopScheduler(): void {
  for (const h of handles) h.clear();
  handles.length = 0;
}
