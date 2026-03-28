import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { remoteConfigTable, bannersTable, appSectionsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAdmin } from "../../lib/auth";

const router: IRouter = Router();

async function upsertConfig(key: string, value: string) {
  const existing = await db.select().from(remoteConfigTable).where(eq(remoteConfigTable.key, key)).limit(1);
  if (existing.length > 0) {
    await db.update(remoteConfigTable).set({ value }).where(eq(remoteConfigTable.key, key));
  } else {
    await db.insert(remoteConfigTable).values({ key, value });
  }
}

const DEFAULT_AUTOMATION = {
  abandonedCartPush: true,
  wishlistPriceDrop: true,
  reviewRequest: true,
  supplierTrackingPush: true,
};

async function buildConfigResponse() {
  const [configs, banners, sections] = await Promise.all([
    db.select().from(remoteConfigTable),
    db.select().from(bannersTable),
    db.select().from(appSectionsTable),
  ]);
  const themeRaw = configs.find(c => c.key === "theme")?.value;
  const storeRaw = configs.find(c => c.key === "store")?.value;
  const bankDetailsRaw = configs.find(c => c.key === "bank_details")?.value;
  const automationRaw = configs.find(c => c.key === "automation")?.value;
  const latestUpdate = configs.reduce((latest, c) => c.updatedAt > latest ? c.updatedAt : latest, new Date(0));
  return {
    theme: themeRaw ? JSON.parse(themeRaw) : {},
    store: storeRaw ? JSON.parse(storeRaw) : {},
    bankDetails: bankDetailsRaw ? JSON.parse(bankDetailsRaw) : {},
    automation: automationRaw ? { ...DEFAULT_AUTOMATION, ...(JSON.parse(automationRaw) as object) } : DEFAULT_AUTOMATION,
    banners: banners.map(b => ({ id: b.id, imageUrl: b.imageUrl, linkType: b.linkType, linkValue: b.linkValue, sortOrder: b.sortOrder, isActive: b.isActive })),
    sections: sections.map(s => ({ key: s.key, label: s.label, isVisible: s.isVisible, sortOrder: s.sortOrder, productLimit: s.productLimit })),
    updatedAt: latestUpdate.toISOString(),
  };
}

router.get("/admin/config", requireAdmin, async (_req, res): Promise<void> => {
  res.json(await buildConfigResponse());
});

router.put("/admin/config", requireAdmin, async (req, res): Promise<void> => {
  const { theme, store, bankDetails, automation } = req.body as {
    theme?: unknown; store?: unknown; bankDetails?: unknown; automation?: unknown;
  };
  if (theme) await upsertConfig("theme", JSON.stringify(theme));
  if (store) await upsertConfig("store", JSON.stringify(store));
  if (bankDetails) await upsertConfig("bank_details", JSON.stringify(bankDetails));
  if (automation) await upsertConfig("automation", JSON.stringify(automation));
  res.json(await buildConfigResponse());
});

export default router;
