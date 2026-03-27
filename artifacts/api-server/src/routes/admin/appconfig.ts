import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { remoteConfigTable, bannersTable, appSectionsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";

const router: IRouter = Router();

router.get("/admin/config", requireAdmin, async (_req, res): Promise<void> => {
  const [configs, banners, sections] = await Promise.all([
    db.select().from(remoteConfigTable),
    db.select().from(bannersTable),
    db.select().from(appSectionsTable),
  ]);

  const themeRaw = configs.find(c => c.key === "theme")?.value;
  const storeRaw = configs.find(c => c.key === "store")?.value;
  const theme = themeRaw ? JSON.parse(themeRaw) : {};
  const store = storeRaw ? JSON.parse(storeRaw) : {};

  const latestUpdate = configs.reduce((latest, c) => c.updatedAt > latest ? c.updatedAt : latest, new Date(0));

  res.json({
    theme, store,
    banners: banners.map(b => ({ id: b.id, imageUrl: b.imageUrl, linkType: b.linkType, linkValue: b.linkValue, sortOrder: b.sortOrder, isActive: b.isActive })),
    sections: sections.map(s => ({ key: s.key, label: s.label, isVisible: s.isVisible, sortOrder: s.sortOrder, productLimit: s.productLimit })),
    updatedAt: latestUpdate.toISOString(),
  });
});

router.put("/admin/config", requireAdmin, async (req, res): Promise<void> => {
  const { theme, store } = req.body;

  if (theme) {
    const existing = await db.select().from(remoteConfigTable).where(eq(remoteConfigTable.key, "theme")).limit(1);
    if (existing.length > 0) {
      await db.update(remoteConfigTable).set({ value: JSON.stringify(theme) }).where(eq(remoteConfigTable.key, "theme"));
    } else {
      await db.insert(remoteConfigTable).values({ key: "theme", value: JSON.stringify(theme) });
    }
  }

  if (store) {
    const existing = await db.select().from(remoteConfigTable).where(eq(remoteConfigTable.key, "store")).limit(1);
    if (existing.length > 0) {
      await db.update(remoteConfigTable).set({ value: JSON.stringify(store) }).where(eq(remoteConfigTable.key, "store"));
    } else {
      await db.insert(remoteConfigTable).values({ key: "store", value: JSON.stringify(store) });
    }
  }

  const [configs, banners, sections] = await Promise.all([
    db.select().from(remoteConfigTable),
    db.select().from(bannersTable),
    db.select().from(appSectionsTable),
  ]);

  const themeRaw = configs.find(c => c.key === "theme")?.value;
  const storeRaw = configs.find(c => c.key === "store")?.value;
  const latestUpdate = configs.reduce((latest, c) => c.updatedAt > latest ? c.updatedAt : latest, new Date(0));

  res.json({
    theme: themeRaw ? JSON.parse(themeRaw) : {},
    store: storeRaw ? JSON.parse(storeRaw) : {},
    banners: banners.map(b => ({ id: b.id, imageUrl: b.imageUrl, linkType: b.linkType, linkValue: b.linkValue, sortOrder: b.sortOrder, isActive: b.isActive })),
    sections: sections.map(s => ({ key: s.key, label: s.label, isVisible: s.isVisible, sortOrder: s.sortOrder, productLimit: s.productLimit })),
    updatedAt: latestUpdate.toISOString(),
  });
});

export default router;
