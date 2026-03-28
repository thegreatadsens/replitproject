import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { ordersTable, orderItemsTable, usersTable, productsTable, productImagesTable, syncLogsTable } from "@workspace/db";
import { eq, gte, and, sql, desc, inArray } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";

const router: IRouter = Router();

router.get("/admin/dashboard", requireAdmin, async (_req, res): Promise<void> => {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const [
    revenueToday, revenueWeek, revenueMonth,
    ordersToday, ordersWeek, ordersMonth,
    pendingOrders, dropshipMonth, ownStockMonth,
    newCustomers, totalCustomers, lowStock,
    topProductsSold, lastSyncLog,
  ] = await Promise.all([
    db.select({ v: sql<number>`COALESCE(SUM(total),0)` }).from(ordersTable).where(and(gte(ordersTable.createdAt, todayStart), sql`status != 'cancelled'`)),
    db.select({ v: sql<number>`COALESCE(SUM(total),0)` }).from(ordersTable).where(and(gte(ordersTable.createdAt, weekStart), sql`status != 'cancelled'`)),
    db.select({ v: sql<number>`COALESCE(SUM(total),0)` }).from(ordersTable).where(and(gte(ordersTable.createdAt, monthStart), sql`status != 'cancelled'`)),
    db.select({ v: sql<number>`count(*)` }).from(ordersTable).where(gte(ordersTable.createdAt, todayStart)),
    db.select({ v: sql<number>`count(*)` }).from(ordersTable).where(gte(ordersTable.createdAt, weekStart)),
    db.select({ v: sql<number>`count(*)` }).from(ordersTable).where(gte(ordersTable.createdAt, monthStart)),
    db.select({ v: sql<number>`count(*)` }).from(ordersTable).where(eq(ordersTable.status, "placed")),
    db.select({ v: sql<number>`count(*)` }).from(ordersTable).where(and(gte(ordersTable.createdAt, monthStart), eq(ordersTable.type, "dropship"))),
    db.select({ v: sql<number>`count(*)` }).from(ordersTable).where(and(gte(ordersTable.createdAt, monthStart), eq(ordersTable.type, "own"))),
    db.select({ v: sql<number>`count(*)` }).from(usersTable).where(gte(usersTable.createdAt, weekStart)),
    db.select({ v: sql<number>`count(*)` }).from(usersTable),
    db.select({ v: sql<number>`count(*)` }).from(productsTable).where(sql`stock_qty < 5 AND is_visible = true`),
    db.select({
      productId: orderItemsTable.productId,
      totalSold: sql<number>`SUM(quantity)`,
      revenue: sql<number>`SUM(price * quantity)`,
    }).from(orderItemsTable).groupBy(orderItemsTable.productId).orderBy(desc(sql`SUM(quantity)`)).limit(10),
    db.select().from(syncLogsTable).orderBy(desc(syncLogsTable.createdAt)).limit(1),
  ]);

  type TopProduct = { id: number | null; title: string; imageUrl: string | null; totalSold: number; revenue: number };
  let topProducts: TopProduct[] = [];
  if (topProductsSold.length) {
    const productIds = topProductsSold.map(r => r.productId).filter((id): id is number => id !== null);
    const products = productIds.length > 0 ? await db.select().from(productsTable).where(inArray(productsTable.id, productIds)) : [];
    const images = productIds.length > 0 ? await db.select().from(productImagesTable).where(inArray(productImagesTable.productId, productIds)) : [];
    topProducts = topProductsSold.map(r => {
      const p = products.find(pr => pr.id === r.productId);
      const img = images.find(i => i.productId === r.productId);
      const cloudinary = img?.cloudinaryUrl ?? null;
      const original = img?.originalUrl ?? null;
      const imageUrl = cloudinary ?? (original ? `/api/image?url=${encodeURIComponent(original)}` : null);
      return {
        id: r.productId, title: p?.customTitle || p?.title || "Unknown",
        imageUrl, totalSold: Number(r.totalSold), revenue: Number(r.revenue),
      };
    });
  }

  const profitMonth = (revenueMonth[0]?.v || 0) * 0.25;
  const lastSync = lastSyncLog[0];

  res.json({
    totalRevenueToday: Number(revenueToday[0]?.v || 0),
    totalRevenueWeek: Number(revenueWeek[0]?.v || 0),
    totalRevenueMonth: Number(revenueMonth[0]?.v || 0),
    totalProfitMonth: Math.round(profitMonth * 100) / 100,
    ordersToday: Number(ordersToday[0]?.v || 0),
    ordersWeek: Number(ordersWeek[0]?.v || 0),
    ordersMonth: Number(ordersMonth[0]?.v || 0),
    pendingOrders: Number(pendingOrders[0]?.v || 0),
    dropshipOrdersMonth: Number(dropshipMonth[0]?.v || 0),
    ownStockOrdersMonth: Number(ownStockMonth[0]?.v || 0),
    newCustomersWeek: Number(newCustomers[0]?.v || 0),
    totalCustomers: Number(totalCustomers[0]?.v || 0),
    abandonedCartsCount: 0,
    lowStockCount: Number(lowStock[0]?.v || 0),
    pendingPickPackCount: Number(pendingOrders[0]?.v || 0),
    topProducts,
    syncStatus: {
      lastProductSync: lastSync?.createdAt.toISOString() || null,
      lastPriceSync: null, lastOrderSync: null, lastExchangeRateSync: null,
      isRunning: false, productCount: 0, syncErrors: Number(lastSync?.errorsCount || 0),
    },
  });
});

router.get("/admin/dashboard/revenue", requireAdmin, async (req, res): Promise<void> => {
  const days = parseInt(req.query.days as string || "30", 10);
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const result = await db.select({
    date: sql<string>`DATE(created_at)`,
    revenue: sql<number>`COALESCE(SUM(total),0)`,
    orders: sql<number>`COUNT(*)`,
  }).from(ordersTable).where(gte(ordersTable.createdAt, startDate)).groupBy(sql`DATE(created_at)`);

  res.json(result.map(r => ({
    date: r.date, revenue: Number(r.revenue),
    profit: Math.round(Number(r.revenue) * 0.25 * 100) / 100,
    orders: Number(r.orders),
  })));
});

export default router;
