// The internal unit and its display (MD-0012). Every amount is an integer number of units,
// 1 unit = $0.001. Conversion happens only when an amount is drawn.

export const USD_PER_UNIT = 0.001;

export interface RateTable {
  version: number;
  /** When an admin published it, ISO 8601. */
  publishedAt: string;
  /** Units of each currency per 1 USD. */
  perUsd: Record<string, number>;
}

/** Illustrative demo values, not market data. The admin page edits them. */
export const DEMO_RATES: RateTable = {
  version: 3,
  publishedAt: "2026-11-29T00:00:00Z",
  perUsd: { USD: 1, KRW: 1380, JPY: 151, EUR: 0.93, GBP: 0.79 },
};

/** The display currency a region implies, when the player has not picked one. */
export function currencyForRegion(locale: string): string {
  const region = new Intl.Locale(locale).maximize().region ?? "US";
  const byRegion: Record<string, string> = {
    KR: "KRW",
    US: "USD",
    JP: "JPY",
    GB: "GBP",
  };
  const euro = ["DE", "FR", "ES", "IT", "NL", "BE", "AT", "IE", "PT", "FI"];
  return byRegion[region] ?? (euro.includes(region) ? "EUR" : "USD");
}

/** Converts units to an amount in `currency`, rounded to that currency's minor unit. */
export function convert(
  units: number,
  currency: string,
  rates: RateTable,
): number {
  const rate = rates.perUsd[currency];
  if (rate === undefined) throw new Error(`no rate for ${currency}`);
  const digits =
    new Intl.NumberFormat("en", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2;
  const factor = 10 ** digits;
  return Math.round(units * USD_PER_UNIT * rate * factor) / factor;
}

export function formatMoney(
  units: number,
  locale: string,
  currency: string,
  rates: RateTable,
  signed = false,
): string {
  const amount = convert(units, currency, rates);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    signDisplay: signed ? "exceptZero" : "auto",
  }).format(amount);
}
