import { db } from "@workspace/db";
import { exchangeRatesTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { logger } from "./logger";

interface OpenErApiResponse {
  result: string;
  base_code: string;
  rates: Record<string, number>;
}

const TARGET_CURRENCIES = ["PKR", "USD", "GBP", "EUR", "AED", "CAD", "AUD"];

/**
 * Static fallback rates: 1 USD = N units of each currency (USD base).
 * Used only when live exchange rate fetch fails.
 */
const STATIC_FALLBACK_USD_BASE: Record<string, number> = {
  PKR: 280.0,
  USD: 1.0,
  GBP: 0.787,
  EUR: 0.924,
  AED: 3.673,
  CAD: 1.360,
  AUD: 1.530,
};

export async function fetchAndStoreExchangeRates(): Promise<void> {
  const apiKey = process.env.FIXER_API_KEY;
  let rates: Record<string, number> = {};

  try {
    if (apiKey) {
      const symbols = TARGET_CURRENCIES.join(",");
      const url = `https://data.fixer.io/api/latest?access_key=${apiKey}&base=EUR&symbols=${symbols}`;
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (response.ok) {
        const data = (await response.json()) as { success: boolean; rates: Record<string, number> };
        if (data.success && data.rates?.USD) {
          const eurToUsd = data.rates.USD;
          for (const [currency, eurRate] of Object.entries(data.rates)) {
            if (TARGET_CURRENCIES.includes(currency)) {
              rates[currency] = eurRate / eurToUsd;
            }
          }
          rates.USD = 1.0;
        }
      }
    }

    if (Object.keys(rates).length === 0) {
      const url = "https://open.er-api.com/v6/latest/USD";
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (response.ok) {
        const data = (await response.json()) as OpenErApiResponse;
        if (data.result === "success") {
          for (const currency of TARGET_CURRENCIES) {
            if (data.rates[currency] !== undefined) {
              rates[currency] = data.rates[currency];
            }
          }
          rates.USD = 1.0;
        }
      }
    }

    if (Object.keys(rates).length === 0) {
      logger.warn("Exchange rate fetch failed — using static fallback (USD base)");
      rates = { ...STATIC_FALLBACK_USD_BASE };
    }

    for (const [currency, rate] of Object.entries(rates)) {
      const existing = await db
        .select()
        .from(exchangeRatesTable)
        .where(and(
          eq(exchangeRatesTable.baseCurrency, "USD"),
          eq(exchangeRatesTable.targetCurrency, currency),
        ))
        .limit(1);

      if (existing.length > 0) {
        await db
          .update(exchangeRatesTable)
          .set({ rate, updatedAt: new Date() })
          .where(and(
            eq(exchangeRatesTable.baseCurrency, "USD"),
            eq(exchangeRatesTable.targetCurrency, currency),
          ));
      } else {
        await db
          .insert(exchangeRatesTable)
          .values({ baseCurrency: "USD", targetCurrency: currency, rate });
      }
    }

    logger.info({ currencies: Object.keys(rates), base: "USD" }, "Exchange rates updated");
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    logger.error({ err: message }, "Exchange rate update failed");
  }
}

let _cachedRates: Record<string, number> | null = null;
let _cacheTs = 0;
const CACHE_TTL_MS = 5 * 60 * 1000;

/**
 * Returns all USD-base exchange rates: { PKR: 280, GBP: 0.787, ... }
 * meaning 1 USD = N units of each currency.
 */
export async function getRatesFromDb(): Promise<Record<string, number>> {
  try {
    const rows = await db
      .select()
      .from(exchangeRatesTable)
      .where(eq(exchangeRatesTable.baseCurrency, "USD"));

    if (rows.length === 0) return { ...STATIC_FALLBACK_USD_BASE };
    const result: Record<string, number> = {};
    for (const row of rows) {
      result[row.targetCurrency] = row.rate;
    }
    if (!result.USD) result.USD = 1.0;
    return result;
  } catch {
    return { ...STATIC_FALLBACK_USD_BASE };
  }
}

export async function getCachedRates(): Promise<Record<string, number>> {
  const now = Date.now();
  if (_cachedRates && now - _cacheTs < CACHE_TTL_MS) return _cachedRates;
  _cachedRates = await getRatesFromDb();
  _cacheTs = now;
  return _cachedRates;
}

/**
 * Returns the USD-to-target exchange rate.
 * e.g. getUsdToTargetRate("GBP") ≈ 0.787, getUsdToTargetRate("PKR") ≈ 280
 * USD is the canonical base currency for all price arithmetic.
 */
export async function getUsdToTargetRate(targetCurrency: string): Promise<number> {
  if (targetCurrency === "USD") return 1.0;
  const rates = await getCachedRates();
  return rates[targetCurrency] ?? 1.0;
}

/**
 * Apply psychological pricing to a USD-denominated price, converting to targetCurrency.
 * @param priceUsd - Price in USD (canonical base from DB after normalization)
 * @param targetCurrency - ISO 4217 display currency code
 * @param usdToTargetRate - Exchange rate: how many target units per 1 USD
 */
export function applyPsychologicalPricing(
  priceUsd: number,
  targetCurrency: string,
  usdToTargetRate: number,
): number {
  const converted = priceUsd * usdToTargetRate;

  if (targetCurrency === "PKR") {
    if (converted >= 1000) return Math.ceil(converted / 100) * 100 - 1;
    if (converted >= 100) return Math.ceil(converted / 10) * 10 - 1;
    return Math.round(converted);
  }

  if (converted < 1) return Math.round(converted * 100) / 100;
  return Math.ceil(converted + 0.01) - 0.01;
}

/**
 * Converts a PKR price (as stored in the DB) to the target display currency,
 * routing through USD as the canonical base: PKR → USD → target.
 *
 * DB prices are stored in PKR for historical/operational reasons.
 * All external pricing math treats USD as the canonical unit at rest.
 *
 * @param pricePkr - Raw price from DB (PKR)
 * @param targetCurrency - Desired display currency
 * @param rates - USD-base rate map (pass pre-fetched for bulk conversion)
 */
export function convertDbPriceToDisplay(
  pricePkr: number,
  targetCurrency: string,
  rates: Record<string, number>,
): number {
  const pkrPerUsd = rates["PKR"] ?? 280;
  const usdToTarget = rates[targetCurrency] ?? 1.0;
  const priceUsd = pricePkr / pkrPerUsd;
  return applyPsychologicalPricing(priceUsd, targetCurrency, usdToTarget);
}

/** @deprecated use getUsdToTargetRate — kept for legacy callers */
export async function getCurrencyRate(targetCurrency: string): Promise<number> {
  return getUsdToTargetRate(targetCurrency);
}
