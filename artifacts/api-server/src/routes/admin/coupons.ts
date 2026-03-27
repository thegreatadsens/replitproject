import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { couponsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";

const router: IRouter = Router();

router.get("/admin/coupons", requireAdmin, async (_req, res): Promise<void> => {
  const coupons = await db.select().from(couponsTable);
  res.json(coupons.map(c => ({ id: c.id, code: c.code, type: c.type, value: c.value, minOrderAmount: c.minOrderAmount, maxUsage: c.maxUsage, usageCount: c.usageCount, expiresAt: c.expiresAt?.toISOString() || null, isActive: c.isActive })));
});

router.post("/admin/coupons", requireAdmin, async (req, res): Promise<void> => {
  const { code, type, value, minOrderAmount, maxUsage, expiresAt, isActive } = req.body;
  if (!code || !type || value === undefined) { res.status(400).json({ error: "code, type, value required" }); return; }
  const [c] = await db.insert(couponsTable).values({ code: code.toUpperCase(), type, value, minOrderAmount: minOrderAmount || null, maxUsage: maxUsage || null, expiresAt: expiresAt ? new Date(expiresAt) : null, isActive: isActive !== false }).returning();
  res.status(201).json({ id: c.id, code: c.code, type: c.type, value: c.value, minOrderAmount: c.minOrderAmount, maxUsage: c.maxUsage, usageCount: c.usageCount, expiresAt: c.expiresAt?.toISOString() || null, isActive: c.isActive });
});

router.put("/admin/coupons/:id", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const { code, type, value, minOrderAmount, maxUsage, expiresAt, isActive } = req.body;
  const updates: Record<string, unknown> = {};
  if (code !== undefined) updates.code = code.toUpperCase();
  if (type !== undefined) updates.type = type;
  if (value !== undefined) updates.value = value;
  if (minOrderAmount !== undefined) updates.minOrderAmount = minOrderAmount;
  if (maxUsage !== undefined) updates.maxUsage = maxUsage;
  if (expiresAt !== undefined) updates.expiresAt = expiresAt ? new Date(expiresAt) : null;
  if (isActive !== undefined) updates.isActive = isActive;
  const [c] = await db.update(couponsTable).set(updates).where(eq(couponsTable.id, id)).returning();
  if (!c) { res.status(404).json({ error: "Coupon not found" }); return; }
  res.json({ id: c.id, code: c.code, type: c.type, value: c.value, minOrderAmount: c.minOrderAmount, maxUsage: c.maxUsage, usageCount: c.usageCount, expiresAt: c.expiresAt?.toISOString() || null, isActive: c.isActive });
});

router.delete("/admin/coupons/:id", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  await db.delete(couponsTable).where(eq(couponsTable.id, id));
  res.sendStatus(204);
});

export default router;
