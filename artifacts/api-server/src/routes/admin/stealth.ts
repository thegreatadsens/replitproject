import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { statusRewritesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";

const router: IRouter = Router();

router.get("/admin/status-rewrites", requireAdmin, async (_req, res): Promise<void> => {
  const rewrites = await db.select().from(statusRewritesTable);
  res.json(rewrites.map(r => ({ id: r.id, supplierStatus: r.supplierStatus, brandedStatus: r.brandedStatus, sortOrder: r.sortOrder })));
});

router.put("/admin/status-rewrites", requireAdmin, async (req, res): Promise<void> => {
  const rewrites = req.body as any[];
  if (!Array.isArray(rewrites)) { res.status(400).json({ error: "array expected" }); return; }
  for (const r of rewrites) {
    if (r.id) {
      await db.update(statusRewritesTable).set({ supplierStatus: r.supplierStatus, brandedStatus: r.brandedStatus, sortOrder: r.sortOrder }).where(eq(statusRewritesTable.id, r.id));
    }
  }
  const updated = await db.select().from(statusRewritesTable);
  res.json(updated.map(r => ({ id: r.id, supplierStatus: r.supplierStatus, brandedStatus: r.brandedStatus, sortOrder: r.sortOrder })));
});

export default router;
