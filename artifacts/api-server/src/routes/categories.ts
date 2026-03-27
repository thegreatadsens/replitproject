import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { categoriesTable, productsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";

const router: IRouter = Router();

router.get("/categories", async (_req, res): Promise<void> => {
  const categories = await db.select().from(categoriesTable).where(eq(categoriesTable.isVisible, true));
  const result = await Promise.all(categories.map(async (c) => {
    const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(productsTable)
      .where(eq(productsTable.categoryId, c.id));
    return { id: c.id, name: c.name, iconUrl: c.iconUrl, color: c.color, sortOrder: c.sortOrder, isVisible: c.isVisible, productCount: Number(count) };
  }));
  res.json(result);
});

export default router;
