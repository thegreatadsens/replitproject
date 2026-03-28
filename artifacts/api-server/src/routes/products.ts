import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { productsTable, productImagesTable, productVariantsTable, productReviewsTable } from "@workspace/db";
import type { Product } from "@workspace/db";
import { eq, and, like, gte, lte, desc, asc, sql, inArray, avg, count } from "drizzle-orm";
import type { SQL, AnyColumn } from "drizzle-orm";
import { resolveStealthImageUrl, getCachedCloudinaryConfig, ALLOWED_IMAGE_HOSTS, PRIVATE_IP_RE } from "../lib/image-proxy";
import { convertDbPriceToDisplay, getCachedRates } from "../lib/exchange-rates";

const SUPPORTED_CURRENCIES = new Set(["PKR", "USD", "GBP", "EUR", "AED", "CAD", "AUD"]);

/**
 * Parse the currency query param.
 * Defaults to USD — USD is the canonical display base when no preference is given.
 */
function parseCurrency(raw: unknown): string {
  const c = typeof raw === "string" ? raw.toUpperCase() : "USD";
  return SUPPORTED_CURRENCIES.has(c) ? c : "USD";
}

const router: IRouter = Router();

type SafeProduct = Omit<Product, "aliproviderId" | "supplierLink" | "alidropshipCost" | "woocommerceId">;

function sanitizeProduct(p: Product): SafeProduct {
  const { aliproviderId: _a, supplierLink: _s, alidropshipCost: _c, woocommerceId: _w, ...safe } = p;
  return safe;
}

router.get("/products", async (req, res): Promise<void> => {
  const page = parseInt(req.query.page as string || "1", 10);
  const limit = parseInt(req.query.limit as string || "20", 10);
  const offset = (page - 1) * limit;

  const currency = parseCurrency(req.query.currency);
  const [rates, cloudinaryCfg] = await Promise.all([getCachedRates(), getCachedCloudinaryConfig()]);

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

  let orderBy: AnyColumn | SQL = desc(productsTable.createdAt);
  if (sortBy === "price_asc") orderBy = asc(productsTable.price);
  else if (sortBy === "price_desc") orderBy = desc(productsTable.price);
  else if (sortBy === "newest") orderBy = desc(productsTable.createdAt);
  else if (sortBy === "popularity") orderBy = desc(productsTable.isBestSeller);
  else if (sortBy === "discount") orderBy = sql`(${productsTable.price} - COALESCE(${productsTable.salePrice}, ${productsTable.price})) DESC`;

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
    const displayPrice = convertDbPriceToDisplay(p.price, currency, rates);
    const displaySalePrice = p.salePrice !== null ? convertDbPriceToDisplay(p.salePrice, currency, rates) : null;
    const discountPercent = displaySalePrice !== null ? Math.round(((displayPrice - displaySalePrice) / displayPrice) * 100) : null;
    return {
      id: p.id,
      title: p.customTitle || p.title,
      imageUrl: resolveStealthImageUrl(img?.cloudinaryUrl ?? null, img?.originalUrl ?? null, cloudinaryCfg),
      price: displayPrice,
      salePrice: displaySalePrice,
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

router.get("/image", async (req, res): Promise<void> => {
  const rawUrl = req.query.url as string;
  if (!rawUrl) { res.status(400).json({ error: "Missing url" }); return; }

  let decoded: string;
  try {
    decoded = decodeURIComponent(rawUrl);
  } catch {
    res.status(400).json({ error: "Invalid url encoding" });
    return;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(decoded);
  } catch {
    res.status(400).json({ error: "Invalid url" });
    return;
  }

  if (!["http:", "https:"].includes(parsedUrl.protocol)) {
    res.status(400).json({ error: "Only http/https allowed" });
    return;
  }

  const { hostname } = parsedUrl;
  if (PRIVATE_IP_RE.test(hostname)) {
    res.status(403).json({ error: "Forbidden host" });
    return;
  }

  const isAllowed = ALLOWED_IMAGE_HOSTS.has(hostname)
    || hostname.endsWith(".alicdn.com")
    || hostname.endsWith(".cloudinary.com")
    || hostname.endsWith(".shopify.com");

  if (!isAllowed) {
    res.status(403).json({ error: "Image host not in allowlist" });
    return;
  }

  try {
    const upstream = await fetch(decoded, {
      headers: { "User-Agent": "MobiShop-Proxy/1.0" },
      signal: AbortSignal.timeout(10000),
    });
    if (!upstream.ok) { res.status(502).json({ error: "Upstream error" }); return; }
    const contentType = upstream.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      res.status(400).json({ error: "Not an image" });
      return;
    }
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86400, immutable");
    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.send(buffer);
  } catch {
    res.status(502).json({ error: "Failed to fetch image" });
  }
});

router.get("/products/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const currency = parseCurrency(req.query.currency);
  const [rates, cloudinaryCfg] = await Promise.all([getCachedRates(), getCachedCloudinaryConfig()]);

  const [product] = await db.select().from(productsTable)
    .where(and(eq(productsTable.id, id), eq(productsTable.isVisible, true))).limit(1);

  if (!product) { res.status(404).json({ error: "Product not found" }); return; }

  const [images, variants, reviewAgg] = await Promise.all([
    db.select().from(productImagesTable).where(eq(productImagesTable.productId, id)),
    db.select().from(productVariantsTable).where(eq(productVariantsTable.productId, id)).orderBy(asc(productVariantsTable.sortOrder)),
    db.select({ avgRating: avg(productReviewsTable.rating), total: count(productReviewsTable.id) })
      .from(productReviewsTable)
      .where(and(eq(productReviewsTable.productId, id), eq(productReviewsTable.isApproved, true))),
  ]);

  const relatedProducts = await db.select().from(productsTable)
    .where(and(
      eq(productsTable.isVisible, true),
      product.categoryId ? eq(productsTable.categoryId, product.categoryId) : sql`true`,
    )).limit(6);

  const relImages = relatedProducts.length > 0
    ? await db.select().from(productImagesTable).where(inArray(productImagesTable.productId, relatedProducts.map(p => p.id)))
    : [];

  const displayPrice = convertDbPriceToDisplay(product.price, currency, rates);
  const displaySalePrice = product.salePrice !== null ? convertDbPriceToDisplay(product.salePrice, currency, rates) : null;
  const discountPercent = displaySalePrice !== null
    ? Math.round(((displayPrice - displaySalePrice) / displayPrice) * 100)
    : null;

  const safe = sanitizeProduct(product);

  res.json({
    id: safe.id,
    title: safe.customTitle || safe.title,
    description: safe.description,
    images: images
      .map(i => resolveStealthImageUrl(i.cloudinaryUrl ?? null, i.originalUrl ?? null, cloudinaryCfg))
      .filter((url): url is string => url !== null),
    price: displayPrice,
    salePrice: displaySalePrice,
    discountPercent,
    inStock: safe.inStock,
    stockQty: safe.stockQty,
    categoryId: safe.categoryId,
    isFeatured: safe.isFeatured,
    deliveryText: safe.deliveryText,
    variants: variants.map(v => ({
      id: v.id, name: v.name, value: v.value,
      price: convertDbPriceToDisplay(v.price ?? 0, currency, rates),
      stockQty: v.stockQty, sku: v.sku,
      imageUrl: v.imageUrl, sortOrder: v.sortOrder,
      combinationKey: v.combinationKey,
    })),
    reviewsSummary: {
      avgRating: reviewAgg[0]?.avgRating ? parseFloat(Number(reviewAgg[0].avgRating).toFixed(1)) : 0,
      total: Number(reviewAgg[0]?.total ?? 0),
    },
    relatedProducts: relatedProducts
      .filter(p => p.id !== id)
      .slice(0, 5)
      .map(p => {
        const img = relImages.find(i => i.productId === p.id);
        const rPrice = convertDbPriceToDisplay(p.price, currency, rates);
        const rSale = p.salePrice !== null ? convertDbPriceToDisplay(p.salePrice, currency, rates) : null;
        return {
          id: p.id, title: p.customTitle || p.title,
          imageUrl: resolveStealthImageUrl(img?.cloudinaryUrl ?? null, img?.originalUrl ?? null),
          price: rPrice, salePrice: rSale,
          discountPercent: rSale !== null ? Math.round(((rPrice - rSale) / rPrice) * 100) : null,
          inStock: p.inStock, categoryId: p.categoryId, isFeatured: p.isFeatured,
        };
      }),
  });
});

export default router;
