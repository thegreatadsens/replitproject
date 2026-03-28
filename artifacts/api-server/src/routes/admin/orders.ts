import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { ordersTable, orderItemsTable, usersTable, addressesTable } from "@workspace/db";
import { eq, and, like, desc, inArray, sql } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";
import { generatePickPackPdf } from "../../lib/pickpack-pdf";

const router: IRouter = Router();

router.get("/admin/orders", requireAdmin, async (req, res): Promise<void> => {
  const page = parseInt(req.query.page as string || "1", 10);
  const limit = parseInt(req.query.limit as string || "20", 10);
  const offset = (page - 1) * limit;
  const status = req.query.status as string | undefined;
  const type = req.query.type as string | undefined;

  const conditions = [];
  if (status) conditions.push(eq(ordersTable.status, status));
  if (type) conditions.push(eq(ordersTable.type, type));
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [totalResult, orders] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(ordersTable).where(whereClause),
    db.select().from(ordersTable).where(whereClause).orderBy(desc(ordersTable.createdAt)).limit(limit).offset(offset),
  ]);

  const orderIds = orders.map(o => o.id);
  const userIds = [...new Set(orders.map(o => o.userId))];
  const addressIds = orders.map(o => o.addressId).filter(Boolean) as number[];

  const [allItems, allUsers, allAddresses] = await Promise.all([
    orderIds.length > 0 ? db.select().from(orderItemsTable).where(inArray(orderItemsTable.orderId, orderIds)) : Promise.resolve([]),
    userIds.length > 0 ? db.select().from(usersTable).where(inArray(usersTable.id, userIds)) : Promise.resolve([]),
    addressIds.length > 0 ? db.select().from(addressesTable).where(inArray(addressesTable.id, addressIds)) : Promise.resolve([]),
  ]);

  const items = orders.map(o => {
    const orderItems = allItems.filter(i => i.orderId === o.id);
    const user = allUsers.find(u => u.id === o.userId);
    const addr = allAddresses.find(a => a.id === o.addressId);
    return {
      id: o.id, customerId: o.userId,
      customerName: user?.name || "Unknown", customerEmail: user?.email || "",
      status: o.status, type: o.type,
      items: orderItems.map(i => ({ id: i.id, productId: i.productId, title: i.title, imageUrl: i.imageUrl, price: i.price, quantity: i.quantity, variantLabel: i.variantLabel })),
      subtotal: o.subtotal, shippingCost: o.shippingCost, discountAmount: o.discountAmount, total: o.total,
      profit: o.profit, paymentMethod: o.paymentMethod, trackingNumber: o.trackingNumber,
      address: addr ? { id: addr.id, label: addr.label, fullName: addr.fullName, phone: addr.phone, addressLine1: addr.addressLine1, addressLine2: addr.addressLine2, city: addr.city, state: addr.state, country: addr.country, postalCode: addr.postalCode, isDefault: addr.isDefault } : null,
      woocommerceOrderId: o.woocommerceOrderId, createdAt: o.createdAt.toISOString(),
    };
  });

  const total = Number(totalResult[0]?.count || 0);
  res.json({ items, total, page, totalPages: Math.ceil(total / limit) });
});

router.get("/admin/orders/:id", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, id)).limit(1);
  if (!order) { res.status(404).json({ error: "Order not found" }); return; }

  type AddressRow = typeof addressesTable.$inferSelect;
  const emptyAddr: AddressRow[] = [];
  const [items, users, addr] = await Promise.all([
    db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, id)),
    db.select().from(usersTable).where(eq(usersTable.id, order.userId)).limit(1),
    order.addressId ? db.select().from(addressesTable).where(eq(addressesTable.id, order.addressId)).limit(1) : Promise.resolve(emptyAddr),
  ]);

  const user = users[0];
  const address = addr[0];

  res.json({
    id: order.id, customerId: order.userId,
    customerName: user?.name || "Unknown", customerEmail: user?.email || "",
    status: order.status, type: order.type,
    items: items.map(i => ({ id: i.id, productId: i.productId, title: i.title, imageUrl: i.imageUrl, price: i.price, quantity: i.quantity, variantLabel: i.variantLabel })),
    subtotal: order.subtotal, shippingCost: order.shippingCost, discountAmount: order.discountAmount, total: order.total,
    profit: order.profit, paymentMethod: order.paymentMethod, trackingNumber: order.trackingNumber,
    address: address ? { id: address.id, label: address.label, fullName: address.fullName, phone: address.phone, addressLine1: address.addressLine1, addressLine2: address.addressLine2, city: address.city, state: address.state, country: address.country, postalCode: address.postalCode, isDefault: address.isDefault } : null,
    woocommerceOrderId: order.woocommerceOrderId, createdAt: order.createdAt.toISOString(),
  });
});

router.get("/admin/orders/:id/pickpack", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, id)).limit(1);
  if (!order) { res.status(404).json({ error: "Order not found" }); return; }

  const [items, address] = await Promise.all([
    db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, id)),
    order.addressId
      ? db.select().from(addressesTable).where(eq(addressesTable.id, order.addressId)).limit(1).then(r => r[0] ?? null)
      : Promise.resolve(null),
  ]);

  if (!address) { res.status(400).json({ error: "No delivery address on this order" }); return; }

  generatePickPackPdf({
    orderId: order.id,
    createdAt: order.createdAt.toISOString(),
    customer: {
      fullName: address.fullName,
      phone: address.phone,
      addressLine1: address.addressLine1,
      addressLine2: address.addressLine2,
      city: address.city,
      state: address.state,
      country: address.country,
      postalCode: address.postalCode,
    },
    items: items.map(i => ({
      title: i.title ?? "Product",
      variantLabel: i.variantLabel,
      quantity: i.quantity,
      price: i.price,
    })),
    subtotal: order.subtotal,
    shippingCost: order.shippingCost,
    discountAmount: order.discountAmount,
    total: order.total,
    notes: order.notes,
  }, res);
});

router.put("/admin/orders/:id/status", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const { status, trackingNumber, courierName } = req.body;
  if (!status) { res.status(400).json({ error: "status required" }); return; }

  const updates: Record<string, unknown> = { status };
  if (trackingNumber !== undefined) updates.trackingNumber = trackingNumber;
  if (courierName !== undefined) updates.courierName = courierName;

  const [order] = await db.update(ordersTable).set(updates).where(eq(ordersTable.id, id)).returning();
  if (!order) { res.status(404).json({ error: "Order not found" }); return; }

  const [items, users] = await Promise.all([
    db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, id)),
    db.select().from(usersTable).where(eq(usersTable.id, order.userId)).limit(1),
  ]);

  res.json({
    id: order.id, customerId: order.userId,
    customerName: users[0]?.name || "Unknown", customerEmail: users[0]?.email || "",
    status: order.status, type: order.type,
    items: items.map(i => ({ id: i.id, productId: i.productId, title: i.title, imageUrl: i.imageUrl, price: i.price, quantity: i.quantity, variantLabel: i.variantLabel })),
    subtotal: order.subtotal, shippingCost: order.shippingCost, discountAmount: order.discountAmount, total: order.total,
    profit: order.profit, paymentMethod: order.paymentMethod, trackingNumber: order.trackingNumber,
    address: null, woocommerceOrderId: order.woocommerceOrderId, createdAt: order.createdAt.toISOString(),
  });
});

export default router;
