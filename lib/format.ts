import type { Currency } from "./types";

// Display helpers. Prices always show in the listing's own currency.

const SYMBOL: Partial<Record<Currency, string>> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  JPY: "¥",
};

/** 92_000_000 EUR → "€92m"; 450_000_000 AED → "AED 450m"; 24e9 JPY → "¥24bn". */
export function formatMoney(amount: number, currency: Currency) {
  const abs = Math.abs(amount);
  const [value, unit] =
    abs >= 1e9 ? [amount / 1e9, "bn"] : abs >= 1e6 ? [amount / 1e6, "m"] : [amount / 1e3, "k"];
  // More decimals for small numbers so €6.25m or HKD 1.65bn don't get rounded away.
  const v = Math.abs(value);
  const digits = v >= 100 ? 0 : v >= 10 ? 1 : 2;
  const num = value.toLocaleString("en-GB", { maximumFractionDigits: digits });
  const symbol = SYMBOL[currency];
  return symbol ? `${symbol}${num}${unit}` : `${currency} ${num}${unit}`;
}

/** 6.75 → "6.75%", 6.8 → "6.80%". Development opportunities have no yield. */
export function formatYield(y: number | null) {
  return y == null ? "n/a" : `${y.toFixed(2)}%`;
}

/** 68000 → "68,000 sq m". */
export function formatArea(sqm: number) {
  return `${sqm.toLocaleString("en-GB")} sq m`;
}

/**
 * A deliberately wide price guide for confidential deals, e.g. €128m → €100m–€200m:
 * enough to qualify interest without revealing the asking price.
 * The band is a "round" step (1, 2, 2.5 or 5 × 10ⁿ) at least 40% of the price.
 */
export function priceBand(price: number, currency: Currency) {
  const magnitude = Math.pow(10, Math.floor(Math.log10(price * 0.4)));
  const step =
    [1, 2, 2.5, 5, 10].map((n) => n * magnitude).find((s) => s >= price * 0.4) ??
    10 * magnitude;
  const low = Math.floor(price / step) * step;
  const high = low + step;
  const from = formatMoney(low, currency);
  const to = formatMoney(high, currency);
  // "SAR 500m–SAR 750m" → "SAR 500m–750m"
  const label = `${from}–${to.startsWith(`${currency} `) ? to.slice(4) : to}`;
  return { low, high, label };
}
