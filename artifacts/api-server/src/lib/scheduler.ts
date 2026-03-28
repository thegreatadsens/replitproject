import { db } from "@workspace/db";
import { cartTable, cartItemsTable, productsTable, abandonedCartsTable, stockAlertsTable } from "@workspace/db";
import { eq, lt, and, sql, isNull } from "drizzle-orm";
import { logger } from "./logger";
import { fetchAndStoreExchangeRates } from "./exchange-rates";
import { runSync } from "../routes/admin/sync";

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
  const cutoff = new Date(Date.now() - 30 * 60 * 1000);
  const staleCarts = await db
    .select({ cartId: cartTable.id, userId: cartTable.userId, updatedAt: cartTable.updatedAt })
    .from(cartTable)
    .where(lt(cartTable.updatedAt, cutoff));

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
      await db.insert(abandonedCartsTable).values({
        userId: cart.userId, items: cartItems, totalValue,
      });
    } else {
      await db.update(abandonedCartsTable).set({ items: cartItems, totalValue })
        .where(eq(abandonedCartsTable.id, existing[0].id));
    }
  }
  logger.info({ checked: staleCarts.length }, "Abandoned cart detection complete");
}

async function checkStockAlerts(): Promise<void> {
  const threshold = 5;
  const lowStockProducts = await db
    .select({ id: productsTable.id, stockQty: productsTable.stockQty, title: productsTable.title })
    .from(productsTable)
    .where(and(
      eq(productsTable.isVisible, true),
      sql`${productsTable.stockQty} < ${threshold}`,
    ));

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
        productId: product.id,
        alertType,
        threshold,
        currentStock: product.stockQty ?? 0,
      });
      logger.warn({ productId: product.id, title: product.title, stockQty: product.stockQty, alertType }, "Stock alert created");
    }
  }
}

async function runScheduledWpSync(): Promise<void> {
  const { remoteConfigTable } = await import("@workspace/db");
  const [raw] = await db.select().from(remoteConfigTable).where(eq(remoteConfigTable.key, "wordpress")).limit(1);
  if (!raw) return;
  const config = JSON.parse(raw.value) as { syncIntervalHours?: number; siteUrl?: string };
  if (!config.siteUrl) return;
  await runSync();
}

export function startScheduler(): void {
  fetchAndStoreExchangeRates().catch(err => {
    logger.warn({ err: err instanceof Error ? err.message : err }, "Initial exchange rate fetch failed");
  });

  handles.push(scheduleInterval(60 * 60 * 1000, fetchAndStoreExchangeRates, "exchange-rates"));
  handles.push(scheduleInterval(30 * 60 * 1000, detectAbandonedCarts, "abandoned-carts"));
  handles.push(scheduleInterval(60 * 60 * 1000, checkStockAlerts, "stock-alerts"));
  handles.push(scheduleInterval(6 * 60 * 60 * 1000, runScheduledWpSync, "wp-sync"));

  logger.info("Scheduler started: exchange-rates(1h), abandoned-carts(30m), stock-alerts(1h), wp-sync(6h)");
}

export function stopScheduler(): void {
  for (const h of handles) h.clear();
  handles.length = 0;
}
