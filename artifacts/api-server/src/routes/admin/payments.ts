import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { paymentGatewaysTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";

const router: IRouter = Router();

router.get("/admin/payment-gateways", requireAdmin, async (_req, res): Promise<void> => {
  const gateways = await db.select().from(paymentGatewaysTable);
  res.json(gateways.map(g => ({ id: g.gatewayId, name: g.name, countries: g.countries, isEnabled: g.isEnabled, sortOrder: g.sortOrder })));
});

router.put("/admin/payment-gateways", requireAdmin, async (req, res): Promise<void> => {
  const gateways = req.body as any[];
  if (!Array.isArray(gateways)) { res.status(400).json({ error: "array expected" }); return; }
  for (const g of gateways) {
    const updates: Record<string, unknown> = {};
    if (g.name !== undefined) updates.name = g.name;
    if (g.countries !== undefined) updates.countries = g.countries;
    if (g.isEnabled !== undefined) updates.isEnabled = g.isEnabled;
    if (g.sortOrder !== undefined) updates.sortOrder = g.sortOrder;
    await db.update(paymentGatewaysTable).set(updates).where(eq(paymentGatewaysTable.gatewayId, g.id));
  }
  const updated = await db.select().from(paymentGatewaysTable);
  res.json(updated.map(g => ({ id: g.gatewayId, name: g.name, countries: g.countries, isEnabled: g.isEnabled, sortOrder: g.sortOrder })));
});

export default router;
