import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { statusRewritesTable, remoteConfigTable } from "@workspace/db";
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
  const rewrites = await db.select().from(statusRewritesTable).orderBy(statusRewritesTable.sortOrder);
  res.json(rewrites.map(r => ({ id: r.id, supplierStatus: r.supplierStatus, brandedStatus: r.brandedStatus, sortOrder: r.sortOrder })));
});

router.post("/admin/status-rewrites", requireAdmin, async (req, res): Promise<void> => {
  const { supplierStatus, brandedStatus, sortOrder } = req.body as {
    supplierStatus?: unknown; brandedStatus?: unknown; sortOrder?: unknown;
  };
  if (!supplierStatus || typeof supplierStatus !== "string") {
    res.status(400).json({ error: "supplierStatus required" });
    return;
  }
  if (!brandedStatus || typeof brandedStatus !== "string") {
    res.status(400).json({ error: "brandedStatus required" });
    return;
  }
  const [created] = await db.insert(statusRewritesTable).values({
    supplierStatus: supplierStatus.toLowerCase().trim(),
    brandedStatus: brandedStatus.trim(),
    sortOrder: typeof sortOrder === "number" ? sortOrder : 99,
  }).returning();
  res.status(201).json({ id: created.id, supplierStatus: created.supplierStatus, brandedStatus: created.brandedStatus, sortOrder: created.sortOrder });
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
  const updated = await db.select().from(statusRewritesTable).orderBy(statusRewritesTable.sortOrder);
  res.json(updated.map(r => ({ id: r.id, supplierStatus: r.supplierStatus, brandedStatus: r.brandedStatus, sortOrder: r.sortOrder })));
});

router.delete("/admin/status-rewrites/:id", requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "invalid id" }); return; }
  await db.delete(statusRewritesTable).where(eq(statusRewritesTable.id, id));
  res.json({ ok: true });
});

router.get("/admin/stealth-config", requireAdmin, async (_req, res): Promise<void> => {
  const [row] = await db.select().from(remoteConfigTable).where(eq(remoteConfigTable.key, "cloudinary")).limit(1);
  const data = row ? (JSON.parse(row.value) as { cloudName?: string; preset?: string }) : {};
  res.json({ cloudName: data.cloudName ?? "", preset: data.preset ?? "q_auto,f_auto" });
});

router.put("/admin/stealth-config", requireAdmin, async (req, res): Promise<void> => {
  const { cloudName, preset } = req.body as { cloudName?: unknown; preset?: unknown };
  const value = JSON.stringify({
    cloudName: typeof cloudName === "string" ? cloudName.trim() : "",
    preset: typeof preset === "string" ? preset.trim() : "q_auto,f_auto",
  });
  const [existing] = await db.select().from(remoteConfigTable).where(eq(remoteConfigTable.key, "cloudinary")).limit(1);
  if (existing) {
    await db.update(remoteConfigTable).set({ value, updatedAt: new Date() }).where(eq(remoteConfigTable.key, "cloudinary"));
  } else {
    await db.insert(remoteConfigTable).values({ key: "cloudinary", value });
  }
  res.json({ ok: true });
});

export default router;
