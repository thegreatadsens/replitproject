import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { productsTable, productImagesTable, productVariantsTable, categoriesTable } from "@workspace/db";
import { eq, and, like, gte, lte, desc, asc, sql, or, inArray } from "drizzle-orm";

const router: IRouter = Router();

function sanitizeProduct(p: any): any {
  const { aliproviderId: _a, supplierLink: _s, alidropshipCost: _c, woocommerceId: _w, ...safe } = p;
  return safe;
}

router.get("/products", async (req, res): Promise<void> => {
  const page = parseInt(req.query.page as string || "1", 10);
  const limit = parseInt(req.query.limit as string || "20", 10);
  const offset = (page - 1) * limit;

  const categoryId = req.query.category ? parseInt(req.query.category as string, 10) : null;
  const search = req.query.search as string | undefined;
  const minPrice = req.query.minPrice ? parseFloat(req.query.minPrice as string) : null;
  const maxPrice = req.query.maxPrice ? parseFloat(req.query.maxPrice as string) : null;
  const inStock = req.query.inStock === "true" ? true : req.query.inStock === "false" ? false : null;
  const onSale = req.query.onSale === "true";
  const featured = req.query.featured === "true";
  const section = req.query.section as string | undefined;
  const sortBy = req.query.sortBy as string | undefined;

  const conditions = [eq(productsTable.isVisible, true)];
  if (categoryId) conditions.push(eq(productsTable.categoryId, categoryId));
  if (search) conditions.push(like(productsTable.title, `%${search}%`));
  if (minPrice !== null) conditions.push(gte(productsTable.price, minPrice));
  if (maxPrice !== null) conditions.push(lte(productsTable.price, maxPrice));
  if (inStock !== null) conditions.push(eq(productsTable.inStock, inStock));
  if (featured) conditions.push(eq(productsTable.isFeatured, true));
  if (section === "new_arrivals") conditions.push(eq(productsTable.isNewArrival, true));
  if (section === "best_sellers") conditions.push(eq(productsTable.isBestSeller, true));
  if (section === "trending") conditions.push(eq(productsTable.isTrending, true));
  if (section === "featured") conditions.push(eq(productsTable.isFeatured, true));
  if (onSale) conditions.push(sql`${productsTable.salePrice} IS NOT NULL`);

  let orderBy: any = desc(productsTable.createdAt);
  if (sortBy === "price_asc") orderBy = asc(productsTable.price);
  else if (sortBy === "price_desc") orderBy = desc(productsTable.price);
  else if (sortBy === "newest") orderBy = desc(productsTable.createdAt);
  else if (sortBy === "popularity") orderBy = desc(productsTable.isBestSeller);

  const whereClause = and(...conditions);

  const [totalResult, products] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(productsTable).where(whereClause),
    db.select().from(productsTable).where(whereClause).orderBy(orderBy).limit(limit).offset(offset),
  ]);

  const total = Number(totalResult[0]?.count || 0);
  const productIds = products.map(p => p.id);
  const images = productIds.length > 0
    ? await db.select().from(productImagesTable).where(inArray(productImagesTable.productId, productIds))
    : [];

  const items = products.map(p => {
    const img = images.find(i => i.productId === p.id && i.isPrimary) || images.find(i => i.productId === p.id);
    const discountPercent = p.salePrice ? Math.round(((p.price - p.salePrice) / p.price) * 100) : null;
    return {
      id: p.id,
      title: p.customTitle || p.title,
      imageUrl: img?.cloudinaryUrl || img?.originalUrl || null,
      price: p.price,
      salePrice: p.salePrice,
      discountPercent,
      inStock: p.inStock,
      categoryId: p.categoryId,
      isFeatured: p.isFeatured,
    };
  });

  res.json({ items, total, page, limit, totalPages: Math.ceil(total / limit) });
});

router.get("/products/search/autocomplete", async (req, res): Promise<void> => {
  const q = req.query.q as string || "";
  if (!q || q.length < 2) { res.json([]); return; }
  const results = await db.select({ title: productsTable.title, customTitle: productsTable.customTitle })
    .from(productsTable)
    .where(and(eq(productsTable.isVisible, true), like(productsTable.title, `%${q}%`)))
    .limit(8);
  res.json(results.map(r => r.customTitle || r.title));
});

router.get("/products/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [product] = await db.select().from(productsTable)
    .where(and(eq(productsTable.id, id), eq(productsTable.isVisible, true))).limit(1);

  if (!product) { res.status(404).json({ error: "Product not found" }); return; }

  const [images, variants] = await Promise.all([
    db.select().from(productImagesTable).where(eq(productImagesTable.productId, id)),
    db.select().from(productVariantsTable).where(eq(productVariantsTable.productId, id)),
  ]);

  const relatedProducts = await db.select().from(productsTable)
    .where(and(
      eq(productsTable.isVisible, true),
      product.categoryId ? eq(productsTable.categoryId, product.categoryId) : sql`true`,
    )).limit(6);

  const relImages = relatedProducts.length > 0
    ? await db.select().from(productImagesTable).where(inArray(productImagesTable.productId, relatedProducts.map(p => p.id)))
    : [];

  const discountPercent = product.salePrice
    ? Math.round(((product.price - product.salePrice) / product.price) * 100)
    : null;

  res.json({
    id: product.id,
    title: product.customTitle || product.title,
    description: product.description,
    images: images.map(i => i.cloudinaryUrl || i.originalUrl),
    price: product.price,
    salePrice: product.salePrice,
    discountPercent,
    inStock: product.inStock,
    stockQty: product.stockQty,
    categoryId: product.categoryId,
    isFeatured: product.isFeatured,
    deliveryText: product.deliveryText,
    variants: variants.map(v => ({ id: v.id, name: v.name, value: v.value, price: v.price, stockQty: v.stockQty })),
    relatedProducts: relatedProducts
      .filter(p => p.id !== id)
      .slice(0, 5)
      .map(p => {
        const img = relImages.find(i => i.productId === p.id);
        return {
          id: p.id, title: p.customTitle || p.title,
          imageUrl: img?.cloudinaryUrl || img?.originalUrl || null,
          price: p.price, salePrice: p.salePrice,
          discountPercent: p.salePrice ? Math.round(((p.price - p.salePrice) / p.price) * 100) : null,
          inStock: p.inStock, categoryId: p.categoryId, isFeatured: p.isFeatured,
        };
      }),
  });
});

export default router;
