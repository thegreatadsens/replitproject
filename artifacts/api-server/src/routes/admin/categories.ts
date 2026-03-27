import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { categoriesTable, productsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";

const router: IRouter = Router();

router.get("/admin/categories", requireAdmin, async (_req, res): Promise<void> => {
  const cats = await db.select().from(categoriesTable);
  const result = await Promise.all(cats.map(async (c) => {
    const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(productsTable).where(eq(productsTable.categoryId, c.id));
    return { id: c.id, name: c.name, iconUrl: c.iconUrl, color: c.color, sortOrder: c.sortOrder, isVisible: c.isVisible, productCount: Number(count) };
  }));
  res.json(result);
});

router.post("/admin/categories", requireAdmin, async (req, res): Promise<void> => {
  const { name, iconUrl, color, sortOrder, isVisible } = req.body;
  if (!name) { res.status(400).json({ error: "name required" }); return; }
  const [cat] = await db.insert(categoriesTable).values({ name, iconUrl: iconUrl || null, color: color || null, sortOrder: sortOrder || 0, isVisible: isVisible !== false }).returning();
  res.status(201).json({ id: cat.id, name: cat.name, iconUrl: cat.iconUrl, color: cat.color, sortOrder: cat.sortOrder, isVisible: cat.isVisible, productCount: 0 });
});

router.put("/admin/categories/:id", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const { name, iconUrl, color, sortOrder, isVisible } = req.body;
  const updates: Record<string, unknown> = {};
  if (name !== undefined) updates.name = name;
  if (iconUrl !== undefined) updates.iconUrl = iconUrl;
  if (color !== undefined) updates.color = color;
  if (sortOrder !== undefined) updates.sortOrder = sortOrder;
  if (isVisible !== undefined) updates.isVisible = isVisible;
  const [cat] = await db.update(categoriesTable).set(updates).where(eq(categoriesTable.id, id)).returning();
  if (!cat) { res.status(404).json({ error: "Category not found" }); return; }
  const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(productsTable).where(eq(productsTable.categoryId, id));
  res.json({ id: cat.id, name: cat.name, iconUrl: cat.iconUrl, color: cat.color, sortOrder: cat.sortOrder, isVisible: cat.isVisible, productCount: Number(count) });
});

router.delete("/admin/categories/:id", requireAdmin, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  await db.delete(categoriesTable).where(eq(categoriesTable.id, id));
  res.sendStatus(204);
});

export default router;
