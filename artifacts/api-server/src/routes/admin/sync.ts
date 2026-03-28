import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { syncLogsTable, remoteConfigTable, productsTable, productImagesTable, productVariantsTable, productReviewsTable } from "@workspace/db";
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
  type: string;
}

interface WpAttribute {
  name: string;
  option: string;
}

interface WpVariation {
  id: number;
  sku: string;
  price: string;
  regular_price: string;
  stock_quantity: number | null;
  in_stock: boolean;
  image: WpImage | null;
  attributes: WpAttribute[];
}

interface WpReview {
  id: number;
  reviewer: string;
  reviewer_email: string;
  rating: number;
  review: string;
  verified: boolean;
  date_created: string;
  status: string;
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
    const auth = { username: wpConfig.consumerKey, password: wpConfig.consumerSecret };
    const base = wpConfig.siteUrl.replace(/\/$/, "");

    const response = await axios.get<WpProduct[]>(`${base}/wp-json/wc/v3/products`, {
      auth, params: { per_page: 100 }, timeout: 15000,
    });

    let updated = 0;
    let errors = 0;

    for (const wpProduct of response.data) {
      try {
        const images = wpProduct.images.map((i) => i.src);
        const costMeta = wpProduct.meta_data.find((m) => m.key === "_alidropship_cost");
        const cost = costMeta ? parseFloat(costMeta.value) || null : null;
        const existing = await db.select().from(productsTable).where(eq(productsTable.woocommerceId, wpProduct.id)).limit(1);

        let productId: number;

        if (existing.length > 0) {
          productId = existing[0].id;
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
          productId = newProduct.id;

          for (let i = 0; i < images.length; i++) {
            await db.insert(productImagesTable).values({ productId: newProduct.id, originalUrl: images[i], sortOrder: i, isPrimary: i === 0 });
          }
        }

        if (wpProduct.type === "variable") {
          try {
            const varRes = await axios.get<WpVariation[]>(`${base}/wp-json/wc/v3/products/${wpProduct.id}/variations`, {
              auth, params: { per_page: 100 }, timeout: 10000,
            });
            await db.delete(productVariantsTable).where(eq(productVariantsTable.productId, productId));
            for (let vi = 0; vi < varRes.data.length; vi++) {
              const v = varRes.data[vi];
              const combinationKey = JSON.stringify(Object.fromEntries(v.attributes.map(a => [a.name, a.option])));
              for (const attr of v.attributes) {
                await db.insert(productVariantsTable).values({
                  productId, name: attr.name, value: attr.option,
                  price: parseFloat(v.price) || parseFloat(wpProduct.price) || 0,
                  stockQty: v.stock_quantity ?? (v.in_stock ? 99 : 0),
                  sku: v.sku || null, imageUrl: v.image?.src || null,
                  sortOrder: vi, combinationKey,
                });
              }
            }
          } catch (vErr) {
            logger.warn({ productId, wpId: wpProduct.id }, "Failed to sync variations");
          }
        }

        try {
          const reviewRes = await axios.get<WpReview[]>(`${base}/wp-json/wc/v3/products/reviews`, {
            auth, params: { product: wpProduct.id, per_page: 100, status: "approved" }, timeout: 10000,
          });
          for (const rev of reviewRes.data) {
            const exists = await db.select({ id: productReviewsTable.id })
              .from(productReviewsTable)
              .where(eq(productReviewsTable.sourceId, String(rev.id)))
              .limit(1);
            if (exists.length === 0) {
              await db.insert(productReviewsTable).values({
                productId, reviewerName: rev.reviewer || "Customer",
                reviewerEmail: rev.reviewer_email || null,
                rating: Math.min(5, Math.max(1, rev.rating)),
                comment: rev.review?.replace(/<[^>]+>/g, "").trim() || null,
                verifiedPurchase: rev.verified, source: "woocommerce",
                sourceId: String(rev.id), isApproved: true,
                createdAt: new Date(rev.date_created),
              });
            }
          }
        } catch (_rErr) {
          logger.debug({ productId }, "No reviews or review fetch skipped");
        }

        updated++;
      } catch (pErr) {
        logger.error({ wpId: wpProduct.id, err: pErr }, "Failed to sync product");
        errors++;
      }
    }

    await db.insert(syncLogsTable).values({ type: "products", status: errors > 0 ? "partial" : "success", message: `Synced ${updated} products (${errors} errors), with variants + reviews`, productsUpdated: updated, errorsCount: errors });
    logger.info({ updated, errors }, "WordPress sync completed");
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
