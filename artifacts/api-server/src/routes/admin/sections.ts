import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { appSectionsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";

const router: IRouter = Router();

interface SectionUpdate {
  key: string;
  label?: string;
  isVisible?: boolean;
  sortOrder?: number;
  productLimit?: number;
}

router.get("/admin/sections", requireAdmin, async (_req, res): Promise<void> => {
  const sections = await db.select().from(appSectionsTable);
  res.json(sections.map(s => ({ key: s.key, label: s.label, isVisible: s.isVisible, sortOrder: s.sortOrder, productLimit: s.productLimit })));
});

router.put("/admin/sections", requireAdmin, async (req, res): Promise<void> => {
  if (!Array.isArray(req.body)) { res.status(400).json({ error: "array expected" }); return; }
  const sections: SectionUpdate[] = req.body;
  for (const s of sections) {
    if (typeof s.key !== "string") continue;
    const updates: Partial<typeof appSectionsTable.$inferInsert> = {};
    if (s.label !== undefined) updates.label = s.label;
    if (s.isVisible !== undefined) updates.isVisible = s.isVisible;
    if (s.sortOrder !== undefined) updates.sortOrder = s.sortOrder;
    if (s.productLimit !== undefined) updates.productLimit = s.productLimit;
    await db.update(appSectionsTable).set(updates).where(eq(appSectionsTable.key, s.key));
  }
  const updated = await db.select().from(appSectionsTable);
  res.json(updated.map(s => ({ key: s.key, label: s.label, isVisible: s.isVisible, sortOrder: s.sortOrder, productLimit: s.productLimit })));
});

export default router;
