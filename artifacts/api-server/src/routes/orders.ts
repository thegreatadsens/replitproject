import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  ordersTable, orderItemsTable, orderTimelineTable,
  cartTable, cartItemsTable, productsTable, productImagesTable,
  productVariantsTable, couponsTable, addressesTable, shippingZonesTable, statusRewritesTable,
} from "@workspace/db";
import { eq, and, desc, inArray, sql } from "drizzle-orm";
import { requireAuth } from "../lib/auth";
import { CreateOrderBody } from "@workspace/api-zod";
import { resolveStealthImageUrl } from "../lib/image-proxy";
import { forwardDropshipToWoo } from "../lib/woo-forward";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const STATUS_LABELS: Record<string, string> = {
  placed: "Order Placed", confirmed: "Confirmed", processing: "Processing",
  packed: "Packed", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled",
};

const ORDER_STATUSES = ["placed", "confirmed", "processing", "packed", "shipped", "delivered", "cancelled"];

async function buildTimeline(orderId: number, currentStatus: string) {
  const rewrites = await db.select().from(statusRewritesTable);
  const rewriteMap: Record<string, string> = {};
  rewrites.forEach(r => { rewriteMap[r.supplierStatus] = r.brandedStatus; });

  const currentIndex = ORDER_STATUSES.indexOf(currentStatus);
  return ORDER_STATUSES.filter(s => s !== "cancelled").map((status, idx) => ({
    status,
    label: rewriteMap[status] || STATUS_LABELS[status] || status,
    timestamp: idx <= currentIndex && currentStatus !== "cancelled" ? new Date().toISOString() : null,
    completed: idx <= currentIndex && currentStatus !== "cancelled",
  }));
}

router.get("/orders", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const page = parseInt(req.query.page as string || "1", 10);
  const limit = parseInt(req.query.limit as string || "10", 10);
  const offset = (page - 1) * limit;

  const [total, orders] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(ordersTable).where(eq(ordersTable.userId, userId)),
    db.select().from(ordersTable).where(eq(ordersTable.userId, userId)).orderBy(desc(ordersTable.createdAt)).limit(limit).offset(offset),
  ]);

  const rewrites = await db.select().from(statusRewritesTable);
  const rewriteMap: Record<string, string> = {};
  rewrites.forEach(r => { rewriteMap[r.supplierStatus] = r.brandedStatus; });

  const orderIds = orders.map(o => o.id);
  const allItems = orderIds.length > 0
    ? await db.select().from(orderItemsTable).where(inArray(orderItemsTable.orderId, orderIds))
    : [];
  const addressIds = orders.map(o => o.addressId).filter(Boolean) as number[];
  const allAddresses = addressIds.length > 0
    ? await db.select().from(addressesTable).where(inArray(addressesTable.id, addressIds))
    : [];

  const items = await Promise.all(orders.map(async o => {
    const orderItems = allItems.filter(i => i.orderId === o.id);
    const addr = allAddresses.find(a => a.id === o.addressId);
    const timeline = await buildTimeline(o.id, o.status);

    return {
      id: o.id,
      status: o.status,
      statusLabel: rewriteMap[o.status] || STATUS_LABELS[o.status] || o.status,
      items: orderItems.map(i => ({ id: i.id, productId: i.productId, title: i.title, imageUrl: i.imageUrl, price: i.price, quantity: i.quantity, variantLabel: i.variantLabel })),
      subtotal: o.subtotal, shippingCost: o.shippingCost, discountAmount: o.discountAmount, total: o.total,
      paymentMethod: o.paymentMethod, trackingNumber: o.trackingNumber,
      address: addr ? { id: addr.id, label: addr.label, fullName: addr.fullName, phone: addr.phone, addressLine1: addr.addressLine1, addressLine2: addr.addressLine2, city: addr.city, state: addr.state, country: addr.country, postalCode: addr.postalCode, isDefault: addr.isDefault } : null,
      timeline,
      createdAt: o.createdAt.toISOString(),
    };
  }));

  res.json({ items, total: Number(total[0]?.count || 0), page, totalPages: Math.ceil(Number(total[0]?.count || 0) / limit) });
});

router.post("/orders", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const parsed = CreateOrderBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const { addressId, paymentMethod, couponCode, notes } = parsed.data;

  const [address] = await db.select().from(addressesTable).where(and(eq(addressesTable.id, addressId), eq(addressesTable.userId, userId))).limit(1);
  if (!address) { res.status(400).json({ error: "Address not found" }); return; }

  const [cart] = await db.select().from(cartTable).where(eq(cartTable.userId, userId)).limit(1);
  if (!cart) { res.status(400).json({ error: "Cart is empty" }); return; }

  const cartItems = await db.select().from(cartItemsTable).where(eq(cartItemsTable.cartId, cart.id));
  if (!cartItems.length) { res.status(400).json({ error: "Cart is empty" }); return; }

  const productIds = cartItems.map(i => i.productId);
  const [products, images, variants] = await Promise.all([
    db.select().from(productsTable).where(inArray(productsTable.id, productIds)),
    db.select().from(productImagesTable).where(inArray(productImagesTable.productId, productIds)),
    db.select().from(productVariantsTable),
  ]);

  let subtotal = 0;
  const orderItemsData: typeof orderItemsTable.$inferInsert[] = [];

  for (const item of cartItems) {
    const product = products.find(p => p.id === item.productId);
    if (!product) continue;
    const variant = item.variantId ? variants.find(v => v.id === item.variantId) : null;
    const price = variant?.price ?? product.salePrice ?? product.price;
    const img = images.find(i => i.productId === item.productId);
    subtotal += price * item.quantity;
    orderItemsData.push({
      orderId: 0,
      productId: item.productId, variantId: item.variantId,
      title: product.customTitle || product.title,
      imageUrl: resolveStealthImageUrl(img?.cloudinaryUrl ?? null, img?.originalUrl ?? null),
      price, cost: product.alidropshipCost || null, quantity: item.quantity,
      variantLabel: variant ? `${variant.name}: ${variant.value}` : null,
    });
  }

  let discountAmount = 0;
  if (couponCode) {
    const [coupon] = await db.select().from(couponsTable).where(eq(couponsTable.code, couponCode.toUpperCase())).limit(1);
    if (coupon && coupon.isActive && (!coupon.minOrderAmount || subtotal >= coupon.minOrderAmount) && (!coupon.maxUsage || coupon.usageCount < coupon.maxUsage)) {
      discountAmount = coupon.type === "percentage" ? subtotal * (coupon.value / 100) : coupon.value;
      await db.update(couponsTable).set({ usageCount: coupon.usageCount + 1 }).where(eq(couponsTable.id, coupon.id));
    }
  }

  const shippingZones = await db.select().from(shippingZonesTable);
  const zone = shippingZones.find(z => z.countries.includes(address.country)) || shippingZones.find(z => z.countries.length === 0);
  let shippingCost = zone?.shippingCost || 0;
  if (zone?.freeShippingThreshold && subtotal >= zone.freeShippingThreshold) shippingCost = 0;

  const total = Math.max(0, subtotal - discountAmount + shippingCost);
  const hasDropship = products.some(p => orderItemsData.some(oi => oi.productId === p.id) && p.type === "dropship");
  const hasOwn = products.some(p => orderItemsData.some(oi => oi.productId === p.id) && p.type === "own");
  const orderType = hasDropship && hasOwn ? "mixed" : hasDropship ? "dropship" : "own";

  const [order] = await db.insert(ordersTable).values({
    userId, status: "placed", type: orderType, subtotal, shippingCost, discountAmount,
    total, profit: null, paymentMethod, couponCode, addressId, notes,
  }).returning();

  const finalItems = orderItemsData.map(i => ({ ...i, orderId: order.id }));
  await db.insert(orderItemsTable).values(finalItems);
  await db.delete(cartItemsTable).where(eq(cartItemsTable.cartId, cart.id));

  // Forward dropship items to WooCommerce, then persist the returned Woo order ID
  // so the scheduler's pullSupplierTracking can match orders for status sync.
  if (orderType === "dropship" || orderType === "mixed") {
    const dropshipProductIds = new Set(
      products.filter(p => p.type === "dropship").map(p => p.id)
    );
    const dropshipForwardItems = orderItemsData
      .filter(oi => dropshipProductIds.has(oi.productId))
      .map(oi => {
        const product = products.find(p => p.id === oi.productId);
        return {
          productId: oi.productId,
          title: oi.title ?? "",
          price: oi.price,
          quantity: oi.quantity,
          woocommerceId: product?.woocommerceId ?? null,
        };
      });
    // Run asynchronously but capture the result for ID persistence
    forwardDropshipToWoo(order.id, dropshipForwardItems, {
      fullName: address.fullName,
      phone: address.phone,
      addressLine1: address.addressLine1,
      city: address.city,
      state: address.state,
      country: address.country,
      postalCode: address.postalCode,
    }).then(wooOrderId => {
      if (wooOrderId) {
        db.update(ordersTable)
          .set({ woocommerceOrderId: parseInt(wooOrderId, 10) })
          .where(eq(ordersTable.id, order.id))
          .catch((err: unknown) => {
            const msg = err instanceof Error ? err.message : String(err);
            logger.error({ orderId: order.id, err: msg }, "Failed to persist woocommerceOrderId");
          });
      }
    }).catch(() => { /* forward failure is non-fatal — logged inside forwardDropshipToWoo */ });
  }

  const insertedItems = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, order.id));
  const timeline = await buildTimeline(order.id, order.status);

  res.status(201).json({
    id: order.id, status: order.status, statusLabel: STATUS_LABELS[order.status],
    items: insertedItems.map(i => ({ id: i.id, productId: i.productId, title: i.title, imageUrl: i.imageUrl, price: i.price, quantity: i.quantity, variantLabel: i.variantLabel })),
    subtotal: order.subtotal, shippingCost: order.shippingCost, discountAmount: order.discountAmount, total: order.total,
    paymentMethod: order.paymentMethod, trackingNumber: null,
    address: { id: address.id, label: address.label, fullName: address.fullName, phone: address.phone, addressLine1: address.addressLine1, addressLine2: address.addressLine2, city: address.city, state: address.state, country: address.country, postalCode: address.postalCode, isDefault: address.isDefault },
    timeline, createdAt: order.createdAt.toISOString(),
  });
});

router.get("/orders/:id", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const [order] = await db.select().from(ordersTable).where(and(eq(ordersTable.id, id), eq(ordersTable.userId, userId))).limit(1);
  if (!order) { res.status(404).json({ error: "Order not found" }); return; }

  const emptyAddr: (typeof addressesTable.$inferSelect)[] = [];
  const [items, addr, rewrites] = await Promise.all([
    db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, id)),
    order.addressId ? db.select().from(addressesTable).where(eq(addressesTable.id, order.addressId)).limit(1) : Promise.resolve(emptyAddr),
    db.select().from(statusRewritesTable),
  ]);

  const rewriteMap: Record<string, string> = {};
  rewrites.forEach(r => { rewriteMap[r.supplierStatus] = r.brandedStatus; });
  const timeline = await buildTimeline(id, order.status);
  const address = addr[0];

  res.json({
    id: order.id, status: order.status, statusLabel: rewriteMap[order.status] || STATUS_LABELS[order.status] || order.status,
    items: items.map(i => ({ id: i.id, productId: i.productId, title: i.title, imageUrl: i.imageUrl, price: i.price, quantity: i.quantity, variantLabel: i.variantLabel })),
    subtotal: order.subtotal, shippingCost: order.shippingCost, discountAmount: order.discountAmount, total: order.total,
    paymentMethod: order.paymentMethod, trackingNumber: order.trackingNumber,
    address: address ? { id: address.id, label: address.label, fullName: address.fullName, phone: address.phone, addressLine1: address.addressLine1, addressLine2: address.addressLine2, city: address.city, state: address.state, country: address.country, postalCode: address.postalCode, isDefault: address.isDefault } : null,
    timeline, createdAt: order.createdAt.toISOString(),
  });
});

router.post("/orders/:id/cancel", requireAuth, async (req, res): Promise<void> => {
  const userId = req.user!.userId;
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const [order] = await db.select().from(ordersTable).where(and(eq(ordersTable.id, id), eq(ordersTable.userId, userId))).limit(1);
  if (!order) { res.status(404).json({ error: "Order not found" }); return; }
  if (["shipped", "delivered"].includes(order.status)) { res.status(400).json({ error: "Cannot cancel shipped orders" }); return; }

  const [updated] = await db.update(ordersTable).set({ status: "cancelled" }).where(eq(ordersTable.id, id)).returning();
  const items = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, id));
  const timeline = await buildTimeline(id, "cancelled");

  res.json({
    id: updated.id, status: updated.status, statusLabel: "Cancelled",
    items: items.map(i => ({ id: i.id, productId: i.productId, title: i.title, imageUrl: i.imageUrl, price: i.price, quantity: i.quantity, variantLabel: i.variantLabel })),
    subtotal: updated.subtotal, shippingCost: updated.shippingCost, discountAmount: updated.discountAmount, total: updated.total,
    paymentMethod: updated.paymentMethod, trackingNumber: null, address: null,
    timeline, createdAt: updated.createdAt.toISOString(),
  });
});

export default router;
