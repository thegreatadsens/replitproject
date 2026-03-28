import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { productsTable, productImagesTable, productVariantsTable } from "@workspace/db";
import { eq, and, like, inArray, sql } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";

type ProductRow = typeof productsTable.$inferSelect;

const router: IRouter = Router();

async function buildAdminProduct(p: ProductRow) {
  const [images, variants] = await Promise.all([
    db.select().from(productImagesTable).where(eq(productImagesTable.productId, p.id)),
    db.select().from(productVariantsTable).where(eq(productVariantsTable.productId, p.id)),
  ]);
  const profitMargin = p.price && p.alidropshipCost ? Math.round(((p.price - p.alidropshipCost) / p.price) * 100) : null;
  return {
    id: p.id, type: p.type,
    title: p.title, customTitle: p.customTitle, description: p.description,
    images: images.map(i => i.originalUrl),
    cloudinaryUrls: images.map(i => i.cloudinaryUrl || i.originalUrl),
    price: p.price, salePrice: p.salePrice,
    alidropshipCost: p.alidropshipCost, profitMargin,
    stockQty: p.stockQty, inStock: p.inStock, categoryId: p.categoryId,
    isFeatured: p.isFeatured, isNewArrival: p.isNewArrival, isBestSeller: p.isBestSeller,
    isTrending: p.isTrending, isVisible: p.isVisible, deliveryText: p.deliveryText,
    lastSyncedAt: p.lastSyncedAt?.toISOString() || null,
    createdAt: p.createdAt.toISOString(),
  };
}

router.get("/admin/products", requireAdmin, async (req, res): Promise<void> => {
  const page = parseInt(req.query.page as string || "1", 10);
  const limit = parseInt(req.query.limit as string || "20", 10);
  const offset = (page - 1) * limit;
  const type = req.query.type as string | undefined;
  const search = req.query.search as string | undefined;
  const category = req.query.category ? parseInt(req.query.category as string, 10) : null;

  const conditions = [];
  if (type) conditions.push(eq(productsTable.type, type));
  if (search) conditions.push(like(productsTable.title, `%${search}%`));
  if (category) conditions.push(eq(productsTable.categoryId, category));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [totalResult, products] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(productsTable).where(whereClause),
    db.select().from(productsTable).where(whereClause).limit(limit).offset(offset),
  ]);

  const total = Number(totalResult[0]?.count || 0);
  const productIds = products.map(p => p.id);
  const images = productIds.length > 0
    ? await db.select().from(productImagesTable).where(inArray(productImagesTable.productId, productIds))
    : [];

  const items = products.map(p => {
    const profitMargin = p.price && p.alidropshipCost ? Math.round(((p.price - p.alidropshipCost) / p.price) * 100) : null;
    return {
      id: p.id, type: p.type, title: p.title, customTitle: p.customTitle, description: p.description,
      images: images.filter(i => i.productId === p.id).map(i => i.originalUrl),
      cloudinaryUrls: images.filter(i => i.productId === p.id).map(i => i.cloudinaryUrl || i.originalUrl),
      price: p.price, salePrice: p.salePrice, alidropshipCost: p.alidropshipCost, profitMargin,
      stockQty: p.stockQty, inStock: p.inStock, categoryId: p.categoryId,
      isFeatured: p.isFeatured, isNewArrival: p.isNewArrival, isBestSeller: p.isBestSeller,
      isTrending: p.isTrending, isVisible: p.isVisible, deliveryText: p.deliveryText,
      lastSyncedAt: p.lastSyncedAt?.toISOString() || null, createdAt: p.createdAt.toISOString(),
    };
  });

  res.json({ items, total, page, totalPages: Math.ceil(total / limit) });
});

router.get("/admin/products/:id", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const [p] = await db.select().from(productsTable).where(eq(productsTable.id, id)).limit(1);
  if (!p) { res.status(404).json({ error: "Product not found" }); return; }
  res.json(await buildAdminProduct(p));
});

router.post("/admin/products", requireAdmin, async (req, res): Promise<void> => {
  const { title, description, images = [], price, salePrice, stockQty, categoryId, isFeatured, isNewArrival, isBestSeller, deliveryText } = req.body;
  if (!title || !price) { res.status(400).json({ error: "title and price required" }); return; }

  const [p] = await db.insert(productsTable).values({
    title, description, price, salePrice: salePrice || null,
    stockQty: stockQty || 0, inStock: (stockQty || 0) > 0,
    categoryId: categoryId || null, isFeatured: isFeatured || false,
    isNewArrival: isNewArrival || false, isBestSeller: isBestSeller || false,
    isTrending: false, isVisible: true, deliveryText: deliveryText || null, type: "own",
  }).returning();

  for (let i = 0; i < images.length; i++) {
    await db.insert(productImagesTable).values({ productId: p.id, originalUrl: images[i], sortOrder: i, isPrimary: i === 0 });
  }

  res.status(201).json(await buildAdminProduct(p));
});

router.put("/admin/products/:id", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const { customTitle, description, price, salePrice, stockQty, categoryId, isFeatured, isNewArrival, isBestSeller, isTrending, isVisible, deliveryText } = req.body;

  const updates: Record<string, unknown> = {};
  if (customTitle !== undefined) updates.customTitle = customTitle;
  if (description !== undefined) updates.description = description;
  if (price !== undefined) updates.price = price;
  if (salePrice !== undefined) updates.salePrice = salePrice;
  if (stockQty !== undefined) { updates.stockQty = stockQty; updates.inStock = stockQty > 0; }
  if (categoryId !== undefined) updates.categoryId = categoryId;
  if (isFeatured !== undefined) updates.isFeatured = isFeatured;
  if (isNewArrival !== undefined) updates.isNewArrival = isNewArrival;
  if (isBestSeller !== undefined) updates.isBestSeller = isBestSeller;
  if (isTrending !== undefined) updates.isTrending = isTrending;
  if (isVisible !== undefined) updates.isVisible = isVisible;
  if (deliveryText !== undefined) updates.deliveryText = deliveryText;

  const [p] = await db.update(productsTable).set(updates).where(eq(productsTable.id, id)).returning();
  if (!p) { res.status(404).json({ error: "Product not found" }); return; }
  res.json(await buildAdminProduct(p));
});

router.delete("/admin/products/:id", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  await db.delete(productImagesTable).where(eq(productImagesTable.productId, id));
  await db.delete(productVariantsTable).where(eq(productVariantsTable.productId, id));
  await db.delete(productsTable).where(eq(productsTable.id, id));
  res.sendStatus(204);
});

router.put("/admin/products/margin-rule", requireAdmin, async (req, res): Promise<void> => {
  const { marginPercent, roundingStrategy } = req.body;
  if (!marginPercent || !roundingStrategy) { res.status(400).json({ error: "marginPercent and roundingStrategy required" }); return; }

  const products = await db.select().from(productsTable).where(eq(productsTable.type, "dropship"));
  for (const p of products) {
    if (!p.alidropshipCost) continue;
    let newPrice = p.alidropshipCost * (1 + marginPercent / 100);
    if (roundingStrategy === "nearest_99") newPrice = Math.ceil(newPrice) - 0.01;
    else if (roundingStrategy === "nearest_49") newPrice = Math.floor(newPrice) + 0.49;
    await db.update(productsTable).set({ price: Math.round(newPrice * 100) / 100 }).where(eq(productsTable.id, p.id));
  }

  res.json({ marginPercent, roundingStrategy });
});

export default router;
