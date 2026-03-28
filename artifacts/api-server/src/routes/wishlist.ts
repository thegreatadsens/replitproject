import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { wishlistTable, productsTable, productImagesTable } from "@workspace/db";
import { eq, and, inArray } from "drizzle-orm";
import { requireAuth } from "../lib/auth";
import { resolveStealthImageUrl } from "../lib/image-proxy";

const router: IRouter = Router();

router.get("/wishlist", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const wishlist = await db.select().from(wishlistTable).where(eq(wishlistTable.userId, userId));
  if (!wishlist.length) { res.json([]); return; }

  const productIds = wishlist.map(w => w.productId);
  const [products, images] = await Promise.all([
    db.select().from(productsTable).where(inArray(productsTable.id, productIds)),
    db.select().from(productImagesTable).where(inArray(productImagesTable.productId, productIds)),
  ]);

  res.json(products.map(p => {
    const img = images.find(i => i.productId === p.id);
    return {
      id: p.id, title: p.customTitle || p.title,
      imageUrl: resolveStealthImageUrl(img?.cloudinaryUrl ?? null, img?.originalUrl ?? null),
      price: p.price, salePrice: p.salePrice,
      discountPercent: p.salePrice ? Math.round(((p.price - p.salePrice) / p.price) * 100) : null,
      inStock: p.inStock, categoryId: p.categoryId, isFeatured: p.isFeatured,
    };
  }));
});

router.post("/wishlist", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const { productId } = req.body;
  if (!productId) { res.status(400).json({ error: "productId required" }); return; }

  const [product] = await db
    .select({ price: productsTable.price, salePrice: productsTable.salePrice })
    .from(productsTable)
    .where(eq(productsTable.id, productId))
    .limit(1);

  const priceSnapshot = product ? (product.salePrice ?? product.price) : null;

  await db.insert(wishlistTable).values({ userId, productId, priceSnapshot }).onConflictDoNothing();
  res.status(201).json({ success: true });
});

router.delete("/wishlist/:productId", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const raw = Array.isArray(req.params.productId) ? req.params.productId[0] : req.params.productId;
  const productId = parseInt(raw, 10);
  await db.delete(wishlistTable).where(and(eq(wishlistTable.userId, userId), eq(wishlistTable.productId, productId)));
  res.sendStatus(204);
});

export default router;
