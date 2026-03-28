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

export function applyPsychologicalPricing(priceUsd: number, targetCurrency: string, rate: number): number {
  const converted = priceUsd * rate;

  if (targetCurrency === "PKR") {
    if (converted >= 1000) return Math.floor(converted / 100) * 100 - 1;
    if (converted >= 100) return Math.floor(converted / 10) * 10 - 1;
    return Math.round(converted);
  }

  if (converted >= 100) return Math.floor(converted) - 0.01;
  if (converted >= 10) return Math.floor(converted * 10) / 10 - 0.01;
  return Math.round(converted * 100) / 100;
}
