import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { syncLogsTable, remoteConfigTable, productsTable, productImagesTable } from "@workspace/db";
import { eq, desc, sql } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";
import { logger } from "../../lib/logger";

const router: IRouter = Router();

let isSyncing = false;

interface WpImage {
  src: string;
}

interface WpMetaData {
  key: string;
  value: string;
}

interface WpProduct {
  id: number;
  name: string;
  price: string;
  stock_quantity: number | null;
  in_stock: boolean;
  images: WpImage[];
  meta_data: WpMetaData[];
}

interface WpSyncConfig {
  siteUrl: string;
  consumerKey: string;
  consumerSecret: string;
  syncIntervalHours: number;
}

async function getWordpressConfig(): Promise<WpSyncConfig | null> {
  const [raw] = await db.select().from(remoteConfigTable).where(eq(remoteConfigTable.key, "wordpress")).limit(1);
  return raw ? (JSON.parse(raw.value) as WpSyncConfig) : null;
}

export async function runSync(): Promise<void> {
  if (isSyncing) return;
  isSyncing = true;
  try {
    const wpConfig = await getWordpressConfig();
    if (!wpConfig?.siteUrl) {
      await db.insert(syncLogsTable).values({ type: "products", status: "error", message: "WordPress not configured", productsUpdated: 0, errorsCount: 1 });
      isSyncing = false;
      return;
    }

    const axios = (await import("axios")).default;
    const response = await axios.get<WpProduct[]>(`${wpConfig.siteUrl}/wp-json/wc/v3/products`, {
      auth: { username: wpConfig.consumerKey, password: wpConfig.consumerSecret },
      params: { per_page: 100 },
      timeout: 15000,
    });

    let updated = 0;
    for (const wpProduct of response.data) {
      const images = wpProduct.images.map((i) => i.src);
      const costMeta = wpProduct.meta_data.find((m) => m.key === "_alidropship_cost");
      const cost = costMeta ? parseFloat(costMeta.value) || null : null;
      const existing = await db.select().from(productsTable).where(eq(productsTable.woocommerceId, wpProduct.id)).limit(1);

      if (existing.length > 0) {
        await db.update(productsTable).set({
          title: wpProduct.name, price: parseFloat(wpProduct.price) || 0,
          stockQty: wpProduct.stock_quantity || 0, inStock: wpProduct.in_stock,
          alidropshipCost: cost, lastSyncedAt: new Date(),
        }).where(eq(productsTable.woocommerceId, wpProduct.id));
      } else {
        const [newProduct] = await db.insert(productsTable).values({
          type: "dropship", title: wpProduct.name, price: parseFloat(wpProduct.price) || 0,
          stockQty: wpProduct.stock_quantity || 0, inStock: wpProduct.in_stock,
          alidropshipCost: cost, woocommerceId: wpProduct.id, lastSyncedAt: new Date(), isVisible: true,
        }).returning();

        for (let i = 0; i < images.length; i++) {
          await db.insert(productImagesTable).values({ productId: newProduct.id, originalUrl: images[i], sortOrder: i, isPrimary: i === 0 });
        }
      }
      updated++;
    }

    await db.insert(syncLogsTable).values({ type: "products", status: "success", message: `Synced ${updated} products from WordPress`, productsUpdated: updated, errorsCount: 0 });
    logger.info({ updated }, "WordPress sync completed");
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sync failed";
    logger.error({ err: message }, "WordPress sync failed");
    await db.insert(syncLogsTable).values({ type: "products", status: "error", message, productsUpdated: 0, errorsCount: 1 });
  } finally {
    isSyncing = false;
  }
}

router.get("/admin/sync/status", requireAdmin, async (_req, res): Promise<void> => {
  const [lastLog, productCount] = await Promise.all([
    db.select().from(syncLogsTable).orderBy(desc(syncLogsTable.createdAt)).limit(1),
    db.select({ count: sql<number>`count(*)` }).from(productsTable).where(eq(productsTable.type, "dropship")),
  ]);
  const last = lastLog[0];
  res.json({
    lastProductSync: last?.createdAt.toISOString() || null,
    lastPriceSync: null, lastOrderSync: null, lastExchangeRateSync: null,
    isRunning: isSyncing,
    productCount: Number(productCount[0]?.count || 0),
    syncErrors: Number(last?.errorsCount || 0),
  });
});

router.post("/admin/sync/trigger", requireAdmin, async (_req, res): Promise<void> => {
  runSync().catch(err => logger.error({ err }, "Background sync error"));
  res.json({ lastProductSync: null, lastPriceSync: null, lastOrderSync: null, lastExchangeRateSync: null, isRunning: true, productCount: 0, syncErrors: 0 });
});

router.get("/admin/sync/logs", requireAdmin, async (req, res): Promise<void> => {
  const limit = parseInt(req.query.limit as string || "50", 10);
  const logs = await db.select().from(syncLogsTable).orderBy(desc(syncLogsTable.createdAt)).limit(limit);
  res.json(logs.map(l => ({ id: l.id, type: l.type, status: l.status, message: l.message, productsUpdated: l.productsUpdated, errorsCount: l.errorsCount, createdAt: l.createdAt.toISOString() })));
});

router.get("/admin/sync/wordpress-config", requireAdmin, async (_req, res): Promise<void> => {
  const config = await getWordpressConfig();
  res.json(config || { siteUrl: "", consumerKey: "", consumerSecret: "", syncIntervalHours: 6 });
});

router.put("/admin/sync/wordpress-config", requireAdmin, async (req, res): Promise<void> => {
  const { siteUrl, consumerKey, consumerSecret, syncIntervalHours } = req.body as WpSyncConfig;
  const value = JSON.stringify({ siteUrl, consumerKey, consumerSecret, syncIntervalHours });
  const existing = await db.select().from(remoteConfigTable).where(eq(remoteConfigTable.key, "wordpress")).limit(1);
  if (existing.length > 0) {
    await db.update(remoteConfigTable).set({ value }).where(eq(remoteConfigTable.key, "wordpress"));
  } else {
    await db.insert(remoteConfigTable).values({ key: "wordpress", value });
  }
  res.json({ siteUrl, consumerKey, consumerSecret, syncIntervalHours });
});

export default router;
