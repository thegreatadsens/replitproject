import { db } from "@workspace/db";
import { exchangeRatesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "./logger";

interface ExchangeRateApiResponse {
  result: string;
  base_code: string;
  rates: Record<string, number>;
}

const STATIC_FALLBACK: Record<string, number> = {
  PKR: 1,
  USD: 0.00357,
  GBP: 0.00281,
  EUR: 0.00330,
  AED: 0.01316,
  CAD: 0.00485,
  AUD: 0.00546,
};

export async function fetchAndStoreExchangeRates(): Promise<void> {
  const apiKey = process.env.FIXER_API_KEY;

  try {
    let rates: Record<string, number> = {};

    if (apiKey) {
      const url = `https://data.fixer.io/api/latest?access_key=${apiKey}&base=EUR&symbols=PKR,USD,GBP,EUR,AED,CAD,AUD`;
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (response.ok) {
        const data = (await response.json()) as { success: boolean; rates: Record<string, number> };
        if (data.success && data.rates.PKR) {
          const pkrBase = data.rates.PKR;
          for (const [currency, euroRate] of Object.entries(data.rates)) {
            rates[currency] = euroRate / pkrBase;
          }
          rates.PKR = 1;
        }
      }
    }

    if (Object.keys(rates).length === 0) {
      const url = "https://open.er-api.com/v6/latest/PKR";
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (response.ok) {
        const data = (await response.json()) as ExchangeRateApiResponse;
        if (data.result === "success") {
          for (const currency of Object.keys(STATIC_FALLBACK)) {
            if (data.rates[currency] !== undefined) {
              rates[currency] = data.rates[currency];
            }
          }
          rates.PKR = 1;
        }
      }
    }

    if (Object.keys(rates).length === 0) {
      logger.warn("Exchange rate fetch failed — using static fallback rates");
      rates = { ...STATIC_FALLBACK };
    }

    for (const [currency, rate] of Object.entries(rates)) {
      const existing = await db
        .select()
        .from(exchangeRatesTable)
        .where(eq(exchangeRatesTable.targetCurrency, currency))
        .limit(1);

      if (existing.length > 0) {
        await db
          .update(exchangeRatesTable)
          .set({ rate, updatedAt: new Date() })
          .where(eq(exchangeRatesTable.targetCurrency, currency));
      } else {
        await db
          .insert(exchangeRatesTable)
          .values({ baseCurrency: "PKR", targetCurrency: currency, rate });
      }
    }

    logger.info({ currencies: Object.keys(rates) }, "Exchange rates updated");
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    logger.error({ err: message }, "Exchange rate update failed");
  }
}

export async function getRatesFromDb(): Promise<Record<string, number>> {
  try {
    const rows = await db.select().from(exchangeRatesTable);
    if (rows.length === 0) return { ...STATIC_FALLBACK };
    const result: Record<string, number> = {};
    for (const row of rows) {
      result[row.targetCurrency] = row.rate;
    }
    return result;
  } catch {
    return { ...STATIC_FALLBACK };
  }
}
