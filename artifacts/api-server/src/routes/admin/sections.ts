import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { appSectionsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";

const router: IRouter = Router();

router.get("/admin/sections", requireAdmin, async (_req, res): Promise<void> => {
  const sections = await db.select().from(appSectionsTable);
  res.json(sections.map(s => ({ key: s.key, label: s.label, isVisible: s.isVisible, sortOrder: s.sortOrder, productLimit: s.productLimit })));
});

router.put("/admin/sections", requireAdmin, async (req, res): Promise<void> => {
  const sections = req.body as any[];
  if (!Array.isArray(sections)) { res.status(400).json({ error: "array expected" }); return; }
  for (const s of sections) {
    await db.update(appSectionsTable).set({ label: s.label, isVisible: s.isVisible, sortOrder: s.sortOrder, productLimit: s.productLimit }).where(eq(appSectionsTable.key, s.key));
  }
  const updated = await db.select().from(appSectionsTable);
  res.json(updated.map(s => ({ key: s.key, label: s.label, isVisible: s.isVisible, sortOrder: s.sortOrder, productLimit: s.productLimit })));
});

export default router;
