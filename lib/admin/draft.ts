import countriesData from "@/data/countries.json";
import { ASSET_CLASSES, type AssetClassId } from "../taxonomy";
import type { Currency, Tenure } from "../types";

// A property draft: what the "Add property" form holds before the admin
// publishes it. Filled from an uploaded brochure (by the AI, or by the plain
// rules below when the AI isn't available) and always reviewed by a person.

export type Draft = {
  name: string;
  address: string;
  city: string;
  country: string;
  assetClass: AssetClassId | "";
  subType: string;
  /** square metres */
  size: number | null;
  sizeBasis: "GLA" | "NLA" | "GIA" | "";
  /** full amounts in `currency` */
  price: number | null;
  currency: Currency;
  netIncome: number | null;
  yield: number | null;
  tenure: Tenure | "";
  wault: number | null;
  occupancy: number | null;
  yearBuilt: number | null;
  tenants: string;
  summary: string;
  description: string;
  highlights: string[];
};

export const EMPTY_DRAFT: Draft = {
  name: "",
  address: "",
  city: "",
  country: "",
  assetClass: "",
  subType: "",
  size: null,
  sizeBasis: "",
  price: null,
  currency: "EUR",
  netIncome: null,
  yield: null,
  tenure: "",
  wault: null,
  occupancy: null,
  yearBuilt: null,
  tenants: "",
  summary: "",
  description: "",
  highlights: [],
};

export const CURRENCIES: Currency[] = [
  "EUR", "GBP", "USD", "AED", "SAR", "SGD", "HKD", "JPY", "AUD", "ZAR", "KES", "INR", "BRL", "CAD", "MXN",
];

export const COUNTRIES = Object.keys(countriesData.regions).sort();

const SQFT_PER_SQM = 10.7639;

// ─── Cleaning any input (AI output or form) into a valid draft ───────────────

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

function num(v: unknown, min: number, max: number): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[,\s]/g, "")) : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

/**
 * Turn anything (the AI's JSON, a form) into a clean draft: known ids only,
 * numbers in range, text trimmed to length. Unknown or invalid values become
 * empty, never guessed.
 */
export function cleanDraft(raw: Record<string, unknown>): Draft {
  const asset = ASSET_CLASSES.find((a) => a.id === raw.assetClass)?.id ?? "";
  const currency = CURRENCIES.find((c) => c === String(raw.currency ?? "").toUpperCase()) ?? "EUR";
  const countryRaw = str(raw.country, 60);
  const country = COUNTRIES.find((c) => c.toLowerCase() === countryRaw.toLowerCase()) ?? countryRaw;
  // Sizes given in sq ft are converted to sq m (the portal's unit).
  let size = num(raw.size, 1, 10_000_000);
  if (size != null && raw.sizeUnit === "sqft") size = Math.round(size / SQFT_PER_SQM);
  const basis = ["GLA", "NLA", "GIA"].find((b) => b === raw.sizeBasis) as Draft["sizeBasis"] | undefined;
  const highlights = Array.isArray(raw.highlights)
    ? raw.highlights.map((h) => str(String(h).replace(/^[-•*]\s*/, ""), 160)).filter(Boolean).slice(0, 5)
    : typeof raw.highlights === "string"
      ? raw.highlights.split("\n").map((h) => str(h.replace(/^[-•*]\s*/, ""), 160)).filter(Boolean).slice(0, 5)
      : [];
  return {
    name: str(raw.name, 90),
    address: str(raw.address, 120),
    city: str(raw.city, 60),
    country,
    assetClass: asset,
    subType: str(raw.subType, 60),
    size: size == null ? null : Math.round(size),
    sizeBasis: basis ?? "",
    price: num(raw.price, 1, 1e13),
    currency,
    netIncome: num(raw.netIncome, 1, 1e12),
    yield: num(raw.yield, 0.1, 30),
    tenure: raw.tenure === "freehold" || raw.tenure === "leasehold" ? raw.tenure : "",
    wault: num(raw.wault, 0, 99),
    occupancy: num(raw.occupancy, 0, 100),
    yearBuilt: num(raw.yearBuilt, 1500, 2035),
    tenants: str(raw.tenants, 140),
    summary: str(raw.summary, 220),
    description: str(raw.description, 600),
    highlights,
  };
}

/** Which fields hold a value (shown as "from the document" in the form). */
export function filledFields(d: Draft): (keyof Draft)[] {
  return (Object.keys(d) as (keyof Draft)[]).filter((k) => {
    const v = d[k];
    if (k === "currency") return false; // always has a default
    return Array.isArray(v) ? v.length > 0 : v !== null && v !== "";
  });
}

// ─── Rules-only extraction (no AI) ───────────────────────────────────────────

const CURRENCY_SIGNS: [RegExp, Currency][] = [
  [/€|\bEUR\b/, "EUR"],
  [/£|\bGBP\b/, "GBP"],
  [/\bAED\b/, "AED"],
  [/\bSAR\b/, "SAR"],
  [/\bS\$|\bSGD\b/, "SGD"],
  [/\bHK\$|\bHKD\b/, "HKD"],
  [/¥|\bJPY\b/, "JPY"],
  [/\bA\$|\bAUD\b/, "AUD"],
  [/\$|\bUSD\b/, "USD"],
];

/** "€61,500,000", "EUR 61.5m", "£4.3 million" → 61500000 */
function money(text: string): number | null {
  const m = text.match(/([\d][\d,]*(?:\.\d+)?)\s*(bn|billion|m|million|k)?\b/i);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  const unit = (m[2] ?? "").toLowerCase();
  const mult = unit.startsWith("b") ? 1e9 : unit.startsWith("m") ? 1e6 : unit === "k" ? 1e3 : 1;
  return Number.isFinite(n) ? n * mult : null;
}

/** The value after a label on the same line, e.g. "Asking price: €61,500,000". */
function after(text: string, label: RegExp): string | null {
  const line = text.split("\n").find((l) => label.test(l));
  if (!line) return null;
  return line.replace(label, "").replace(/^[\s:–-]+/, "").trim() || null;
}

const ASSET_WORDS: [RegExp, AssetClassId][] = [
  [/logistic|warehouse|distribution|industrial|data cent/i, "industrial"],
  [/hotel|resort|hospitality/i, "hotels"],
  [/office/i, "offices"],
  [/retail|shopping|mall|retail park/i, "retail"],
  [/mixed[- ]use/i, "mixed-use"],
  [/care home|student|school|education|healthcare/i, "other"],
];

/**
 * A plain fallback when the AI isn't available: label lookups ("Asking price",
 * "Net income", "Yield", "Tenure"...) and keyword matching. It fills less than
 * the AI does; the admin completes the rest.
 */
export function ruleExtract(text: string): Draft {
  const t = text.replace(/\r/g, "");
  const priceLine = after(t, /^\s*(asking price|guide price|price|quoting)\b/im);
  const incomeLine = after(t, /^\s*(net (operating )?income|passing rent|net rent|rental income|income)\b/im);
  const yieldLine = after(t, /^\s*(net initial yield|initial yield|niy|yield)\b/im);
  const sizeLine = t.match(/([\d][\d,]*(?:\.\d+)?)\s*(sq\.?\s*m|m²|sqm|square met|sq\.?\s*ft|sqft|square feet)/i);
  const currency = CURRENCY_SIGNS.find(([re]) => re.test(priceLine ?? ""))?.[1];
  const country = COUNTRIES.find((c) => new RegExp(`\\b${c}\\b`, "i").test(t)) ?? "";
  const firstLine = t.split("\n").map((l) => l.trim()).find((l) => l.length > 3 && !/brochure|sample|confidential/i.test(l)) ?? "";
  const highlightsBlock = t.split(/key (?:investment )?highlights/i)[1] ?? "";
  return cleanDraft({
    name: firstLine,
    country,
    city: after(t, /^\s*(location|city)\b/im)?.split(",")[0] ?? "",
    address: after(t, /^\s*address\b/im) ?? "",
    subType: after(t, /^\s*(property type|type)\b/im) ?? "",
    assetClass: ASSET_WORDS.find(([re]) => re.test(t))?.[1] ?? "",
    price: priceLine ? money(priceLine) : null,
    currency: currency ?? "EUR",
    netIncome: incomeLine ? money(incomeLine) : null,
    yield: yieldLine ? Number(yieldLine.match(/(\d+(?:\.\d+)?)\s*%/)?.[1]) : null,
    size: sizeLine ? Number(sizeLine[1].replace(/,/g, "")) : null,
    sizeUnit: sizeLine && /ft|feet/i.test(sizeLine[2]) ? "sqft" : "sqm",
    sizeBasis: t.match(/\b(GLA|NLA|GIA)\b/)?.[1],
    tenure: /\bfreehold\b/i.test(t) ? "freehold" : /\bleasehold\b/i.test(t) ? "leasehold" : "",
    wault: Number(after(t, /^\s*(wault|unexpired lease term)\b/im)?.match(/\d+(\.\d+)?/)?.[0]),
    occupancy: Number(after(t, /^\s*occupancy\b/im)?.match(/\d+(\.\d+)?/)?.[0]),
    yearBuilt: Number(after(t, /^\s*(year built|built|completed)\b/im)?.match(/\b(1[5-9]|20)\d\d\b/)?.[0]),
    tenants: after(t, /^\s*tenants?\b/im) ?? "",
    highlights: highlightsBlock
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => /^[-•*]/.test(l)),
  });
}
