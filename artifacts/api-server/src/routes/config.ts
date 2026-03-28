import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { remoteConfigTable, bannersTable, appSectionsTable, shippingZonesTable, paymentGatewaysTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

async function detectCountryFromIp(ip: string): Promise<string> {
  const isLocal = !ip || ip === "127.0.0.1" || ip === "::1" || ip.startsWith("192.168.") || ip.startsWith("10.") || ip.startsWith("::ffff:127.");
  if (isLocal) return "PK";
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const response = await fetch(`http://ip-api.com/json/${ip}?fields=countryCode`, { signal: controller.signal });
    clearTimeout(timer);
    const json = await response.json() as { countryCode?: string };
    return json.countryCode ?? "PK";
  } catch {
    return "PK";
  }
}

router.get("/config", async (_req, res): Promise<void> => {
  const configs = await db.select().from(remoteConfigTable);
  const banners = await db.select().from(bannersTable).where(eq(bannersTable.isActive, true));
  const sections = await db.select().from(appSectionsTable);

  const themeRaw = configs.find(c => c.key === "theme")?.value;
  const storeRaw = configs.find(c => c.key === "store")?.value;

  const theme = themeRaw ? JSON.parse(themeRaw) : {
    primaryColor: "#FF6B35", secondaryColor: "#2C3E50",
    backgroundColor: "#F8F9FA", cardColor: "#FFFFFF", textColor: "#1A1A1A",
    buttonStyle: "rounded", fontStyle: "modern", darkModeEnabled: false,
  };

  const store = storeRaw ? JSON.parse(storeRaw) : { name: "MobiShop", maintenanceMode: false };

  const latestUpdate = configs.reduce((latest, c) => {
    return c.updatedAt > latest ? c.updatedAt : latest;
  }, new Date(0));

  res.json({
    theme,
    store,
    banners: banners.map(b => ({
      id: b.id, imageUrl: b.imageUrl, linkType: b.linkType, linkValue: b.linkValue,
      sortOrder: b.sortOrder, isActive: b.isActive,
    })),
    sections: sections.map(s => ({
      key: s.key, label: s.label, isVisible: s.isVisible,
      sortOrder: s.sortOrder, productLimit: s.productLimit,
    })),
    updatedAt: latestUpdate.toISOString(),
  });
});

router.get("/config/geo", async (req, res): Promise<void> => {
  const ip = (req.headers["x-forwarded-for"] as string || req.socket.remoteAddress || "").split(",")[0].trim();
  const countryCode = await detectCountryFromIp(ip);

  const zones = await db.select().from(shippingZonesTable);
  const gateways = await db.select().from(paymentGatewaysTable).where(eq(paymentGatewaysTable.isEnabled, true));

  const zone = zones.find(z => z.countries.includes(countryCode)) ||
    zones.find(z => z.countries.length === 0);

  const paymentMethods = gateways
    .filter(g => g.countries.length === 0 || g.countries.includes(countryCode))
    .map(g => g.gatewayId);

  const currency = countryCode === "PK" ? "PKR"
    : countryCode === "GB" ? "GBP"
    : countryCode === "EU" || ["DE","FR","IT","ES","NL","BE","AT","PT","FI","IE"].includes(countryCode) ? "EUR"
    : countryCode === "AE" || countryCode === "SA" ? "AED"
    : countryCode === "CA" ? "CAD"
    : countryCode === "AU" ? "AUD"
    : "USD";

  const PKR_RATES: Record<string, number> = {
    PKR: 1, USD: 0.00357, GBP: 0.00281, EUR: 0.00330,
    AED: 0.01316, CAD: 0.00485, AUD: 0.00546, SAR: 0.01351,
  };
  const exchangeRate = PKR_RATES[currency] ?? 0.00357;

  res.json({
    countryCode,
    currency,
    exchangeRate,
    shippingZone: zone ? {
      id: zone.id, name: zone.name, countries: zone.countries,
      deliveryDaysMin: zone.deliveryDaysMin, deliveryDaysMax: zone.deliveryDaysMax,
      shippingCost: zone.shippingCost, freeShippingThreshold: zone.freeShippingThreshold,
    } : null,
    paymentMethods,
  });
});

export default router;
