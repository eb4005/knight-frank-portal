import type { Currency, Property } from "./types";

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

// --- Listing figures that may be missing -------------------------------------
// Real listings do not always publish every figure (price on application, rent
// not stated, size given as "193 beds"). These helpers show what is published
// and say plainly when something is not, so no figure is ever invented.

type Figures = Pick<
  Property,
  "price" | "priceType" | "currency" | "netIncome" | "yield" | "yieldCalculated" | "size" | "sizeSqft" | "sizeBasis" | "strategy"
>;

/** "£7.5m", or "POA" when the price is on application. */
export function formatPrice(p: Figures) {
  return p.price == null ? "POA" : formatMoney(p.price, p.currency);
}

/** Label for the price figure: "Asking price", "Guide price", "Sold for", "Price". */
export function priceLabel(p: Figures) {
  if (p.priceType === "guide") return "Guide price";
  if (p.priceType === "sold") return "Sold for";
  if (p.priceType === "poa") return "Price";
  return "Asking price";
}

/** Yield, "n/a" for development deals (no income yet), "Not stated" otherwise. */
export function formatYieldOf(p: Figures) {
  if (p.yield != null) return formatYield(p.yield);
  return p.strategy === "Development" ? "n/a" : "Not stated";
}

/** Income, "n/a" for development deals, "Not stated" when not published. */
export function formatIncome(p: Figures) {
  if (p.netIncome != null) return formatMoney(p.netIncome, p.currency);
  return p.strategy === "Development" ? "n/a" : "Not stated";
}

/** The published size: "54,615 sq ft" for UK listings, "68,000 sq m" otherwise; null if none. */
export function formatSize(p: Figures) {
  if (p.sizeSqft) return `${p.sizeSqft.toLocaleString("en-GB")} sq ft`;
  if (p.size != null) return formatArea(p.size);
  return null;
}

/** "12 minutes ago", "yesterday", "3 days ago"; older than two weeks → "4 Dec". */
export function timeAgo(iso: string, now = Date.now()) {
  const seconds = Math.round((Date.parse(iso) - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" });
  const abs = Math.abs(seconds);
  if (abs < 60) return "just now";
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (abs < 86_400) return rtf.format(Math.round(seconds / 3600), "hour");
  if (abs < 14 * 86_400) return rtf.format(Math.round(seconds / 86_400), "day");
  return shortDate(iso);
}

/** "4 Dec 2026". */
export function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** "18 Dec 2026, 14:05 GMT": a timestamp with its time zone (London). */
export function longDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London", timeZoneName: "short" });
}

/** "Good morning / afternoon / evening", by London time. */
export function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/London" }).format(new Date()));
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}
