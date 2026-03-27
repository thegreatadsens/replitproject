import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { shippingZonesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";

const router: IRouter = Router();

router.get("/admin/shipping-zones", requireAdmin, async (_req, res): Promise<void> => {
  const zones = await db.select().from(shippingZonesTable);
  res.json(zones.map(z => ({ id: z.id, name: z.name, countries: z.countries, deliveryDaysMin: z.deliveryDaysMin, deliveryDaysMax: z.deliveryDaysMax, shippingCost: z.shippingCost, freeShippingThreshold: z.freeShippingThreshold })));
});

router.post("/admin/shipping-zones", requireAdmin, async (req, res): Promise<void> => {
  const { name, countries, deliveryDaysMin, deliveryDaysMax, shippingCost, freeShippingThreshold } = req.body;
  if (!name) { res.status(400).json({ error: "name required" }); return; }
  const [z] = await db.insert(shippingZonesTable).values({ name, countries: countries || [], deliveryDaysMin: deliveryDaysMin || 3, deliveryDaysMax: deliveryDaysMax || 7, shippingCost: shippingCost || 0, freeShippingThreshold: freeShippingThreshold || null }).returning();
  res.status(201).json({ id: z.id, name: z.name, countries: z.countries, deliveryDaysMin: z.deliveryDaysMin, deliveryDaysMax: z.deliveryDaysMax, shippingCost: z.shippingCost, freeShippingThreshold: z.freeShippingThreshold });
});

router.put("/admin/shipping-zones/:id", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const { name, countries, deliveryDaysMin, deliveryDaysMax, shippingCost, freeShippingThreshold } = req.body;
  const updates: Record<string, unknown> = {};
  if (name !== undefined) updates.name = name;
  if (countries !== undefined) updates.countries = countries;
  if (deliveryDaysMin !== undefined) updates.deliveryDaysMin = deliveryDaysMin;
  if (deliveryDaysMax !== undefined) updates.deliveryDaysMax = deliveryDaysMax;
  if (shippingCost !== undefined) updates.shippingCost = shippingCost;
  if (freeShippingThreshold !== undefined) updates.freeShippingThreshold = freeShippingThreshold;
  const [z] = await db.update(shippingZonesTable).set(updates).where(eq(shippingZonesTable.id, id)).returning();
  if (!z) { res.status(404).json({ error: "Zone not found" }); return; }
  res.json({ id: z.id, name: z.name, countries: z.countries, deliveryDaysMin: z.deliveryDaysMin, deliveryDaysMax: z.deliveryDaysMax, shippingCost: z.shippingCost, freeShippingThreshold: z.freeShippingThreshold });
});

router.delete("/admin/shipping-zones/:id", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  await db.delete(shippingZonesTable).where(eq(shippingZonesTable.id, id));
  res.sendStatus(204);
});

export default router;
