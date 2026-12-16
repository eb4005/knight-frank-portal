// Imports the real Knight Frank UK listings.
// Usage: node scripts/import-kf-tracker.mjs
//
// Input:  data/source/kf-private-office-2024-10.json — a transcription of the
//         "Private Office Commercial Opportunity Tracker, October 2024" PDF:
//         the printed text (typos included) plus the interpreted values and a
//         note for every judgement call.
// Output: data/kf-properties.json        — listings in the app's Property shape
//         data/source/cleaning-log.md    — every cleaning decision and check
//         public/images/kf/*.jpg         — listing photos (only if the extracted
//                                          PDF photos are available; see PHOTO_DIR)
//
// Rules: published figures are kept exactly. Nothing is estimated except a
// yield where none is published (income ÷ price), which is flagged as
// calculated. Missing values stay null and show as "Not stated".
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const source = JSON.parse(readFileSync(new URL("data/source/kf-private-office-2024-10.json", root)));
const fx = JSON.parse(readFileSync(new URL("data/fx.json", root))).rates;

const SQFT_TO_SQM = 0.09290304;
const DOCUMENT = "KF Private Office Commercial Opportunity Tracker, Oct 2024";
const round = (n) => Math.round(n);
const round2 = (n) => Math.round(n * 100) / 100;

// Obvious typos in the printed text, corrected in what the portal shows.
// The original wording stays in the source file and is listed in the log.
const TYPO_FIXES = [
  ["Reasearch", "Research"],
  ["Crocket & Jones", "Crockett & Jones"],
  ["3..90 years", "3.90 years"],
  ["Baths principal", "Bath's principal"],
  ["implement of additional", "implementation of additional"],
  ["( STC)", "(STC)"],
  ["NSA )", "NSA"],
];
const fixesUsed = new Set();
function clean(text) {
  // "JH:" / "VH:" prefix the two buildings that share one card in the PDF.
  let out = text.replace(/\s+/g, " ").replace(/\b(JH|VH): /g, "").trim();
  for (const [from, to] of TYPO_FIXES) {
    if (out.includes(from)) {
      out = out.replaceAll(from, to);
      fixesUsed.add(`"${from}" → "${to}"`);
    }
  }
  return out;
}

/** Splits text into sentences, keeping figures like "£2.6m" or "c.£1,000,000" intact. */
function sentences(text) {
  return clean(text)
    .split(/(?<=[a-z0-9)%])(?<!\bp\.a|\bapprox|\bc)\.\s+(?=[A-Z0-9(£])/)
    .map((s) => s.replace(/\.$/, "").trim())
    .filter(Boolean);
}

const words = (t) => (t ? t.trim().split(/\s+/).length : 0);
const leadOf = (b) => b.Property ?? b.Properties;

/**
 * Card summary: the first sentence of the printed property description. Where
 * the PDF has only a one-word type ("Office"), the source file supplies a
 * summary written from the printed bullets.
 */
function summaryFor(b, override) {
  if (override) return override;
  const lead = leadOf(b);
  // Hotels and residential have no Property line; their Size line describes them.
  const text = [lead, b.Size, b.Comments].find((t) => words(t) > 4) ?? lead;
  return sentences(text)[0] + ".";
}

// Each printed sentence appears once on the page: the first is the summary,
// comments and key facts become highlights (up to MAX_HIGHLIGHTS), and the
// rest of the description, plus any comments beyond that, is the description.
const MAX_HIGHLIGHTS = 6;
const commentsOf = (b) => (b.Comments ? sentences(b.Comments) : []);

function descriptionFor(b, summary, highlights) {
  const lead = words(leadOf(b)) > 4 ? leadOf(b) : b.Size;
  const spare = commentsOf(b).filter((c) => !highlights.includes(c));
  const rest = [...(words(lead) > 4 ? sentences(lead) : []), ...spare];
  const first = summary.replace(/\.$/, "");
  return rest.filter((s) => s !== first).map((s) => s + ".").join(" ");
}

/**
 * Highlights: the printed comments and the printed facts that are not already
 * shown as headline figures (tenants, terms, rent reviews, tenure detail).
 */
function highlightsFor(b, summary) {
  const out = [];
  // The sale structure (share sale, vacant possession, lease) matters most, so it goes first.
  if (b["Sale Type"]) out.push(clean(b["Sale Type"]));
  out.push(...commentsOf(b).slice(0, MAX_HIGHLIGHTS));
  const tenant = b.Tenant ?? b.Tenants ?? b["Key Tenants"];
  if (tenant && !/^(multi[ -]?let|single let|vacant|tenanted|vp\b.*)$/i.test(tenant.trim())) out.push(`Tenants: ${clean(tenant)}`);
  const term = b["Term / WAULT"] ?? b.Term ?? b.WAULT;
  if (term && /break|expiry/i.test(term) && !/p\d+:/.test(term)) out.push(`Term: ${clean(term)}`);
  if (b.Rent && /review|topped/i.test(b.Rent)) out.push(`Rent: ${clean(b.Rent)}`);
  if (b.Tenure && !/^(freehold|fh|long leasehold)$/i.test(b.Tenure.trim())) out.push(`Tenure: ${clean(b.Tenure)}`);
  // Short non-area sizes ("193 beds", "33 apartments") are useful facts.
  if (b.Size && words(b.Size) <= 6 && !/^[\d,.\s]+sq\.?\s?ft/i.test(clean(b.Size))) out.push(clean(b.Size));
  const first = summary.replace(/\.$/, "");
  return [...new Set(out)].filter((h) => h !== first).slice(0, MAX_HIGHLIGHTS);
}

// ───────────── Photos ─────────────
// The photos were extracted from the PDF with PyMuPDF (one file per listing,
// named p<page>-<position>). They are copied and resized here when present.
const PHOTO_DIR = process.env.KF_PHOTO_DIR;
const photoOut = new URL("public/images/kf/", root);
async function copyPhotos(keys) {
  if (!PHOTO_DIR) return "skipped (set KF_PHOTO_DIR to the extracted PDF photos)";
  const sharp = (await import("sharp")).default;
  mkdirSync(photoOut, { recursive: true });
  for (const key of keys) {
    const from = `${PHOTO_DIR}/${key}.jpg`;
    if (!existsSync(from)) throw new Error(`missing photo ${from}`);
    await sharp(from)
      .resize({ width: 1600, withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true })
      .toFile(new URL(`${key}.jpg`, photoOut).pathname.replace(/^\/([A-Z]:)/, "$1"));
  }
  return `${keys.length} copied`;
}

// ───────────── Build ─────────────
const errors = [];
const checks = [];

const properties = source.listings.map((entry) => {
  const l = entry.interpreted;
  const b = entry.printed.bullets;
  const rate = fx.GBP;
  const summary = summaryFor(b, l.summary);
  const highlights = highlightsFor(b, summary);

  const income = l.income ?? null;
  let yieldPct = l.yield ?? null;
  let yieldCalculated = false;
  if (yieldPct == null && income != null && l.price) {
    yieldPct = round2((income / l.price) * 100);
    yieldCalculated = true;
  }

  // Consistency checks against the printed figures.
  if (l.pricePsf && l.price && l.sizeSqft) {
    const psf = l.price / l.sizeSqft;
    const diff = Math.abs(psf - l.pricePsf) / l.pricePsf;
    if (diff > 0.03) checks.push(`${l.name}: printed £${l.pricePsf} psf, but price ÷ size = £${psf.toFixed(0)} psf (${(diff * 100).toFixed(1)}% apart).`);
  }
  if (l.yield != null && income != null && l.price) {
    const gross = (income / l.price) * 100;
    // Published NIYs deduct purchaser's costs (~6.8% in the UK), so they sit
    // a little below income ÷ price. A big gap points to a typo.
    const ratio = l.yield / gross;
    if (ratio < 0.85 || ratio > 1.02) checks.push(`${l.name}: published NIY ${l.yield}% vs income ÷ price ${gross.toFixed(2)}% (ratio ${ratio.toFixed(2)}). Kept as published.`);
  }

  if (!["offices", "industrial", "retail", "hotels", "mixed-use", "other"].includes(l.assetClass)) errors.push(`${l.id}: unknown asset class ${l.assetClass}`);
  if (!(l.lat > 49 && l.lat < 61 && l.lng > -9 && l.lng < 2)) errors.push(`${l.id}: coordinates outside the UK`);

  return {
    id: l.id,
    name: l.name,
    city: l.city,
    country: "United Kingdom",
    region: "uk",
    assetClass: l.assetClass,
    subType: l.subType,
    address: l.address,
    size: l.sizeSqft ? round(l.sizeSqft * SQFT_TO_SQM) : null,
    ...(l.sizeSqft && { sizeSqft: l.sizeSqft }),
    ...(l.sizeBasis && { sizeBasis: l.sizeBasis }),
    ...(l.keys && { keys: l.keys }),
    price: l.price,
    priceType: l.priceType,
    ...(l.pricePsf && { pricePsf: l.pricePsf }),
    currency: "GBP",
    priceUsd: l.price == null ? null : round(l.price * rate),
    netIncome: income,
    netIncomeUsd: income == null ? null : round(income * rate),
    ...(income != null && { incomeType: l.incomeType ?? "rent" }),
    yield: yieldPct,
    ...(yieldCalculated && { yieldCalculated: true }),
    tenure: l.tenure,
    ...(l.leaseYearsRemaining && { leaseYearsRemaining: l.leaseYearsRemaining }),
    ...(l.wault != null && { wault: l.wault }),
    ...(l.occupancy != null && { occupancy: l.occupancy }),
    ...(l.yearBuilt && { yearBuilt: l.yearBuilt }),
    ...(l.tenants && { tenants: clean(l.tenants) }),
    summary,
    description: descriptionFor(b, summary, highlights),
    highlights,
    images: entry.photo.map((key) => `/images/kf/${key}.jpg`),
    ...(entry.photoCaption && { imageCaption: entry.photoCaption }),
    lat: l.lat,
    lng: l.lng,
    locationPrecision: l.locationPrecision,
    confidential: false,
    status: entry.status === "sold" ? "archived" : "active",
    isSample: false,
    ...(entry.knightFrankSale && { knightFrankSale: true }),
    source: { document: DOCUMENT, page: entry.page, ...(entry.alsoOnPage && { alsoOnPage: entry.alsoOnPage }) },
    listedAt: source.document.date,
  };
});

const ids = new Set();
for (const p of properties) {
  if (ids.has(p.id)) errors.push(`duplicate id ${p.id}`);
  ids.add(p.id);
  if (p.status === "active" && !p.images.length) errors.push(`${p.id}: no photo`);
}
if (errors.length) {
  console.error("Import errors:\n" + errors.join("\n"));
  process.exit(1);
}

writeFileSync(new URL("data/kf-properties.json", root), JSON.stringify(properties, null, 2) + "\n");
const photoResult = await copyPhotos([...new Set(properties.flatMap((p) => p.images).map((u) => u.split("/").pop().replace(".jpg", "")))]);

// ───────────── Cleaning log ─────────────
const active = properties.filter((p) => p.status === "active");
const by = (key) => active.reduce((acc, p) => ((acc[p[key]] = (acc[p[key]] ?? 0) + 1), acc), {});
const log = [
  "# Cleaning log: Knight Frank Private Office tracker (October 2024)",
  "",
  "Generated by `scripts/import-kf-tracker.mjs` from `data/source/kf-private-office-2024-10.json`. Do not edit by hand.",
  "",
  `- Listings in the source: ${source.listings.length} (${active.length} live, ${properties.length - active.length} sold at auction and archived).`,
  `- Excluded from the portal: ${source.excluded.length} (homes and new-build units, not investments).`,
  `- By asset class (live): ${Object.entries(by("assetClass")).map(([k, v]) => `${k} ${v}`).join(", ")}.`,
  `- Price on application: ${active.filter((p) => p.price == null).length}. Guide prices: ${active.filter((p) => p.priceType === "guide").length}.`,
  `- Income not stated: ${active.filter((p) => p.netIncome == null).length}. Size not stated as floor area: ${active.filter((p) => p.size == null).length}.`,
  `- Yields calculated (none published): ${properties.filter((p) => p.yieldCalculated).map((p) => `${p.name} ${p.yield}%`).join(", ")}. Shown as a calculated gross yield (income ÷ price, before purchaser's costs), never as a net initial yield.`,
  `- Photos: ${photoResult}.`,
  "",
  "## General rules",
  "",
  "- Prices, rents, yields, sizes and terms are kept exactly as published. Published net initial yields (NIY) already deduct purchaser's costs, so they are never recalculated.",
  "- Sizes are published in sq ft. The portal stores square metres (sq ft × 0.0929) for filtering and keeps the published sq ft figure for display.",
  "- GBP is converted to USD at the fixed demo rate in `data/fx.json` only for cross-currency filtering; listings display in GBP.",
  "- Asset classes follow the portal's taxonomy. Uses the brief does not name (automotive, visitor attraction, HQ/R&D campus, residential investment) are classed as Other with the specific use as the sub-type.",
  "- Map pins: published postcodes were geocoded with postcodes.io. Where no full postcode is printed, the pin is placed by hand on the street or town and marked as approximate.",
  "- Card summaries, descriptions and highlights reuse the printed wording. Obvious typos are corrected in what the portal shows; the original text stays in the source file.",
  "",
  "## Typos corrected in displayed text",
  "",
  ...[...fixesUsed].map((f) => `- ${f}`),
  "",
  "## Automated consistency checks",
  "",
  ...(checks.length ? checks.map((c) => `- ${c}`) : ["- None."]),
  "",
  "## Decisions per listing",
  "",
  ...source.listings
    .filter((e) => e.notes.length)
    .flatMap((e) => [`**${e.interpreted.name}** (p${e.page}${e.alsoOnPage ? ` and p${e.alsoOnPage}` : ""})`, ...e.notes.map((n) => `- ${n}`), ""]),
  "## Excluded listings",
  "",
  ...source.excluded.map((x) => `- ${x.title} (p${x.page}): ${x.reason}`),
  "",
];
writeFileSync(new URL("data/source/cleaning-log.md", root), log.join("\n"));

console.log(`Wrote ${properties.length} Knight Frank listings (${active.length} live) to data/kf-properties.json`);
console.log("By asset class:", by("assetClass"));
console.log("Photos:", photoResult);
console.log(`Checks flagged: ${checks.length}`);
for (const c of checks) console.log(" -", c);
