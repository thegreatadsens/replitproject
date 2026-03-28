import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { statusRewritesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";

const router: IRouter = Router();

interface RewriteUpdate {
  id: number;
  supplierStatus: string;
  brandedStatus: string;
  sortOrder?: number;
}

router.get("/admin/status-rewrites", requireAdmin, async (_req, res): Promise<void> => {
  const rewrites = await db.select().from(statusRewritesTable);
  res.json(rewrites.map(r => ({ id: r.id, supplierStatus: r.supplierStatus, brandedStatus: r.brandedStatus, sortOrder: r.sortOrder })));
});

router.put("/admin/status-rewrites", requireAdmin, async (req, res): Promise<void> => {
  if (!Array.isArray(req.body)) { res.status(400).json({ error: "array expected" }); return; }
  const rewrites: RewriteUpdate[] = req.body;
  for (const r of rewrites) {
    if (typeof r.id !== "number") continue;
    const updates: Partial<typeof statusRewritesTable.$inferInsert> = {};
    if (r.supplierStatus !== undefined) updates.supplierStatus = r.supplierStatus;
    if (r.brandedStatus !== undefined) updates.brandedStatus = r.brandedStatus;
    if (r.sortOrder !== undefined) updates.sortOrder = r.sortOrder;
    await db.update(statusRewritesTable).set(updates).where(eq(statusRewritesTable.id, r.id));
  }
  const updated = await db.select().from(statusRewritesTable);
  res.json(updated.map(r => ({ id: r.id, supplierStatus: r.supplierStatus, brandedStatus: r.brandedStatus, sortOrder: r.sortOrder })));
});

export default router;
