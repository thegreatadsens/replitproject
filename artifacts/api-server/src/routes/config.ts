import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { remoteConfigTable, bannersTable, appSectionsTable, shippingZonesTable, paymentGatewaysTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { getRatesFromDb } from "../lib/exchange-rates";

const router: IRouter = Router();

const CURRENCY_MAP: Record<string, string> = {
  PK: "PKR", GB: "GBP", DE: "EUR", FR: "EUR", IT: "EUR", ES: "EUR",
  NL: "EUR", BE: "EUR", AT: "EUR", PT: "EUR", FI: "EUR", IE: "EUR",
  AE: "AED", SA: "AED", CA: "CAD", AU: "AUD",
};

async function detectCountryFromIp(ip: string): Promise<string> {
  const isLocal = !ip || ip === "127.0.0.1" || ip === "::1"
    || ip.startsWith("192.168.") || ip.startsWith("10.")
    || ip.startsWith("::ffff:127.");
  if (isLocal) return "PK";
  try {
    // ipapi.co offers free HTTPS geolocation (30k req/month free tier)
    const response = await fetch(`https://ipapi.co/${ip}/country/`, {
      signal: AbortSignal.timeout(2000),
      headers: { Accept: "text/plain" },
    });
    const text = (await response.text()).trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(text)) return text;
    return "PK";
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
  const ip = (req.headers["x-forwarded-for"] as string || req.socket.remoteAddress || "")
    .split(",")[0].trim();
  const countryCode = await detectCountryFromIp(ip);

  const [zones, gateways, rates] = await Promise.all([
    db.select().from(shippingZonesTable),
    db.select().from(paymentGatewaysTable).where(eq(paymentGatewaysTable.isEnabled, true)),
    getRatesFromDb(),
  ]);

  const zone = zones.find(z => z.countries.includes(countryCode)) ||
    zones.find(z => z.countries.length === 0);

  const paymentMethods = gateways
    .filter(g => g.countries.length === 0 || g.countries.includes(countryCode))
    .map(g => g.gatewayId);

  const currency = CURRENCY_MAP[countryCode] ?? "USD";

  // USD is the canonical base currency. All rates in DB are USD-based (rates["USD"]=1).
  // DB product prices are stored in PKR for operational reasons, but are normalized to USD
  // at query time (pkrPrice / usdToPkr = priceUsd) before converting to target display currency.
  // exchangeRate returned here = usdToTarget / usdToPkr (PKR→target multiplier),
  // exposed for reference only — product prices are already converted server-side.
  const usdToTarget = rates[currency] ?? 1.0;
  const usdToPkr = rates["PKR"] ?? 280.0;
  const exchangeRate = usdToPkr > 0 ? usdToTarget / usdToPkr : 1.0;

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
