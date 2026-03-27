import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { bannersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";

const router: IRouter = Router();

router.get("/admin/banners", requireAdmin, async (_req, res): Promise<void> => {
  const banners = await db.select().from(bannersTable);
  res.json(banners.map(b => ({ id: b.id, imageUrl: b.imageUrl, linkType: b.linkType, linkValue: b.linkValue, sortOrder: b.sortOrder, isActive: b.isActive })));
});

router.post("/admin/banners", requireAdmin, async (req, res): Promise<void> => {
  const { imageUrl, linkType, linkValue, sortOrder, isActive } = req.body;
  if (!imageUrl) { res.status(400).json({ error: "imageUrl required" }); return; }
  const [b] = await db.insert(bannersTable).values({ imageUrl, linkType: linkType || null, linkValue: linkValue || null, sortOrder: sortOrder || 0, isActive: isActive !== false }).returning();
  res.status(201).json({ id: b.id, imageUrl: b.imageUrl, linkType: b.linkType, linkValue: b.linkValue, sortOrder: b.sortOrder, isActive: b.isActive });
});

router.put("/admin/banners/:id", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const { imageUrl, linkType, linkValue, sortOrder, isActive } = req.body;
  const updates: Record<string, unknown> = {};
  if (imageUrl !== undefined) updates.imageUrl = imageUrl;
  if (linkType !== undefined) updates.linkType = linkType;
  if (linkValue !== undefined) updates.linkValue = linkValue;
  if (sortOrder !== undefined) updates.sortOrder = sortOrder;
  if (isActive !== undefined) updates.isActive = isActive;
  const [b] = await db.update(bannersTable).set(updates).where(eq(bannersTable.id, id)).returning();
  if (!b) { res.status(404).json({ error: "Banner not found" }); return; }
  res.json({ id: b.id, imageUrl: b.imageUrl, linkType: b.linkType, linkValue: b.linkValue, sortOrder: b.sortOrder, isActive: b.isActive });
});

router.delete("/admin/banners/:id", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  await db.delete(bannersTable).where(eq(bannersTable.id, id));
  res.sendStatus(204);
});

export default router;
