import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { cartTable, cartItemsTable, productsTable, productImagesTable, productVariantsTable } from "@workspace/db";
import { eq, and, inArray } from "drizzle-orm";
import { requireAuth } from "../lib/auth";
import { AddCartItemBody, UpdateCartItemBody } from "@workspace/api-zod";
import { resolveStealthImageUrl } from "../lib/image-proxy";

const router: IRouter = Router();

async function buildCartResponse(userId: number) {
  let [cart] = await db.select().from(cartTable).where(eq(cartTable.userId, userId)).limit(1);
  if (!cart) {
    [cart] = await db.insert(cartTable).values({ userId }).returning();
  }

  const items = await db.select().from(cartItemsTable).where(eq(cartItemsTable.cartId, cart.id));
  if (!items.length) return { items: [], subtotal: 0, itemCount: 0 };

  const productIds = items.map(i => i.productId);
  const [products, images, variants] = await Promise.all([
    db.select().from(productsTable).where(inArray(productsTable.id, productIds)),
    db.select().from(productImagesTable).where(inArray(productImagesTable.productId, productIds)),
    db.select().from(productVariantsTable),
  ]);

  const cartItems = items.map(item => {
    const product = products.find(p => p.id === item.productId);
    const img = images.find(i => i.productId === item.productId);
    const variant = item.variantId ? variants.find(v => v.id === item.variantId) : null;
    const price = variant?.price ?? product?.salePrice ?? product?.price ?? item.price;
    return {
      id: item.id,
      productId: item.productId,
      title: product?.customTitle || product?.title || "Unknown",
      imageUrl: resolveStealthImageUrl(img?.cloudinaryUrl ?? null, img?.originalUrl ?? null),
      price,
      quantity: item.quantity,
      variantId: item.variantId,
      variantLabel: variant ? `${variant.name}: ${variant.value}` : null,
    };
  });

  const subtotal = cartItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const itemCount = cartItems.reduce((sum, i) => sum + i.quantity, 0);

  return { items: cartItems, subtotal: Math.round(subtotal * 100) / 100, itemCount };
}

router.get("/cart", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  res.json(await buildCartResponse(userId));
});

router.post("/cart/items", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const parsed = AddCartItemBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const { productId, quantity, variantId } = parsed.data;

  const [product] = await db.select().from(productsTable).where(eq(productsTable.id, productId)).limit(1);
  if (!product) { res.status(404).json({ error: "Product not found" }); return; }

  let [cart] = await db.select().from(cartTable).where(eq(cartTable.userId, userId)).limit(1);
  if (!cart) [cart] = await db.insert(cartTable).values({ userId }).returning();

  const existingItems = await db.select().from(cartItemsTable)
    .where(and(eq(cartItemsTable.cartId, cart.id), eq(cartItemsTable.productId, productId)));
  const existingItem = existingItems.find(i => i.variantId === (variantId ?? null));

  const price = product.salePrice ?? product.price;

  if (existingItem) {
    await db.update(cartItemsTable)
      .set({ quantity: existingItem.quantity + quantity })
      .where(eq(cartItemsTable.id, existingItem.id));
  } else {
    await db.insert(cartItemsTable).values({ cartId: cart.id, productId, quantity, price, variantId: variantId ?? null });
  }

  res.status(201).json(await buildCartResponse(userId));
});

router.put("/cart/items/:id", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const parsed = UpdateCartItemBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const [cart] = await db.select().from(cartTable).where(eq(cartTable.userId, userId)).limit(1);
  if (!cart) { res.status(404).json({ error: "Cart not found" }); return; }
  const [item] = await db.select().from(cartItemsTable).where(and(eq(cartItemsTable.id, id), eq(cartItemsTable.cartId, cart.id))).limit(1);
  if (!item) { res.status(404).json({ error: "Cart item not found" }); return; }

  if (parsed.data.quantity <= 0) {
    await db.delete(cartItemsTable).where(and(eq(cartItemsTable.id, id), eq(cartItemsTable.cartId, cart.id)));
  } else {
    await db.update(cartItemsTable).set({ quantity: parsed.data.quantity }).where(and(eq(cartItemsTable.id, id), eq(cartItemsTable.cartId, cart.id)));
  }

  res.json(await buildCartResponse(userId));
});

router.delete("/cart/items/:id", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const [cart] = await db.select().from(cartTable).where(eq(cartTable.userId, userId)).limit(1);
  if (!cart) { res.status(404).json({ error: "Cart not found" }); return; }
  const [item] = await db.select().from(cartItemsTable).where(and(eq(cartItemsTable.id, id), eq(cartItemsTable.cartId, cart.id))).limit(1);
  if (!item) { res.status(404).json({ error: "Cart item not found" }); return; }
  await db.delete(cartItemsTable).where(and(eq(cartItemsTable.id, id), eq(cartItemsTable.cartId, cart.id)));
  res.json(await buildCartResponse(userId));
});

router.delete("/cart/clear", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const [cart] = await db.select().from(cartTable).where(eq(cartTable.userId, userId)).limit(1);
  if (cart) await db.delete(cartItemsTable).where(eq(cartItemsTable.cartId, cart.id));
  res.sendStatus(204);
});

export default router;
