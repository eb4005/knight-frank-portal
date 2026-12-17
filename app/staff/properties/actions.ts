"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import countriesData from "@/data/countries.json";
import fxData from "@/data/fx.json";
import { cleanDraft } from "@/lib/admin/draft";
import { requireUser } from "@/lib/auth";
import { getCatalogue, saveCatalogue } from "@/lib/catalogue";
import { getProperty, idTaken } from "@/lib/properties";
import { REGION_POINTS } from "@/lib/region-geo";
import type { AssetClassId, RegionId } from "@/lib/taxonomy";
import type { Property } from "@/lib/types";

// Admin-only property management. Every action re-checks the role on the server.

const FX = fxData.rates as Record<string, number>;
const COUNTRY_REGION = countriesData.regions as Record<string, RegionId>;

/** Library photos per asset class (illustrative; an uploaded photo set would replace them). */
const LIBRARY: Record<AssetClassId, string[]> = {
  industrial: ["industrial-4.jpg", "industrial-5.jpg", "industrial-2.jpg"],
  retail: ["retail-2.jpg", "retail-3.jpg", "retail-1.jpg"],
  offices: ["office-5.jpg", "office-6.jpg", "office-7.jpg"],
  hotels: ["hotel-6.jpg", "hotel-7.jpg", "hotel-8.jpg"],
  "mixed-use": ["mixed-5.jpg", "mixed-6.jpg", "mixed-7.jpg"],
  other: ["education-2.jpg", "education-1.jpg", "city-2.jpg"],
};

function refreshAll() {
  revalidatePath("/", "layout");
}

// ─── Status and confidentiality of any listing ──────────────────────────────

const STATUSES: Property["status"][] = ["active", "under-offer", "archived"];

export async function setListingStatus(id: string, status: string) {
  await requireUser(["admin"]);
  const s = STATUSES.find((x) => x === status);
  if (!s || !(await getProperty(id))) return { error: "Unknown listing or status." };
  return applyChange(id, { status: s });
}

export async function setListingConfidential(id: string, confidential: boolean) {
  await requireUser(["admin"]);
  if (!(await getProperty(id))) return { error: "Unknown listing." };
  return applyChange(id, { confidential });
}

async function applyChange(id: string, change: Partial<Pick<Property, "status" | "confidential">>) {
  const c = await getCatalogue();
  const added = c.added.find((p) => p.id === id);
  if (added) {
    Object.assign(added, change); // an added listing is edited directly
  } else {
    c.overrides[id] = { ...c.overrides[id], ...change };
  }
  if (!(await saveCatalogue(c))) return { error: "The demo's storage is full. Remove an added listing first." };
  refreshAll();
  return { ok: true };
}

/** Remove a listing the admin added (the data-file listings can only be archived). */
export async function removeAddedListing(id: string) {
  await requireUser(["admin"]);
  const c = await getCatalogue();
  c.added = c.added.filter((p) => p.id !== id);
  delete c.overrides[id];
  await saveCatalogue(c);
  refreshAll();
}

// ─── Publish a new listing from the reviewed form ───────────────────────────

export type PublishState = { error?: string; fields?: Record<string, string> } | undefined;

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 60) || "listing";

/** Map pin from OpenStreetMap's free geocoder; null if it can't be found or is slow. */
async function geocode(query: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "kf-capital-access-prototype/1.0" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const [hit] = (await res.json()) as { lat: string; lon: string }[];
    return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
  } catch {
    return null;
  }
}

export async function publishListing(_prev: PublishState, form: FormData): Promise<PublishState> {
  const admin = await requireUser(["admin"]);
  const raw = Object.fromEntries(form);
  // The form asks for price and income in millions (easier to type); the data stores full amounts.
  const millions = (v: FormDataEntryValue | undefined) => {
    const n = Number(String(v ?? "").replace(/,/g, ""));
    return String(v ?? "").trim() && Number.isFinite(n) ? n * 1e6 : null;
  };
  const d = cleanDraft({
    ...raw,
    price: millions(raw.priceM),
    netIncome: millions(raw.incomeM),
    highlights: String(raw.highlights ?? ""),
  });

  const fields: Record<string, string> = {};
  if (!d.name) fields.name = "Enter the property's name.";
  if (!d.city) fields.city = "Enter the city.";
  if (!d.country) fields.country = "Choose the country.";
  if (!d.assetClass) fields.assetClass = "Choose the asset class.";
  if (!d.tenure) fields.tenure = "Choose the tenure.";
  if (!d.summary) fields.summary = "Write a one-line summary.";
  if (String(raw.priceM ?? "").trim() && d.price == null) fields.priceM = "Enter the price in millions, e.g. 61.5.";
  if (String(raw.incomeM ?? "").trim() && d.netIncome == null) fields.incomeM = "Enter the income in millions, e.g. 4.305.";
  if (String(raw.yield ?? "").trim() && d.yield == null) fields.yield = "Enter a yield between 0.1 and 30.";
  if (Object.keys(fields).length) return { error: "Please check the highlighted fields.", fields };

  // Yield: as published; if none, income ÷ price, flagged as calculated (as for the KF data).
  let yieldPct = d.yield;
  let yieldCalculated: true | undefined;
  if (yieldPct == null && d.price && d.netIncome) {
    yieldPct = Math.round((d.netIncome / d.price) * 10000) / 100;
    yieldCalculated = true;
  }

  const region: RegionId = COUNTRY_REGION[d.country] ?? "rest-of-world";
  const lat = Number(raw.lat);
  const lng = Number(raw.lng);
  const typed = String(raw.lat ?? "").trim() && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const where =
    (typed ? { lat, lng } : null) ??
    (await geocode([d.address, d.city, d.country].filter(Boolean).join(", "))) ??
    (await geocode(`${d.city}, ${d.country}`)) ??
    REGION_POINTS[region] ?? { lat: 20, lng: 0 };

  let id = slug(d.name);
  for (let i = 2; await idTaken(id); i++) id = `${slug(d.name)}-${i}`;

  const now = new Date().toISOString();
  const asset = d.assetClass as AssetClassId;
  const status = raw.status === "under-offer" ? "under-offer" : "active";
  const property: Property = {
    id,
    name: d.name,
    city: d.city,
    country: d.country,
    region,
    assetClass: asset,
    subType: d.subType || "Investment",
    ...(d.address ? { address: d.address } : {}),
    size: d.size,
    ...(d.sizeBasis ? { sizeBasis: d.sizeBasis } : {}),
    price: d.price,
    ...(d.price == null ? { priceType: "poa" as const } : {}),
    currency: d.currency,
    priceUsd: d.price == null ? null : Math.round(d.price * (FX[d.currency] ?? 1)),
    netIncome: d.netIncome,
    netIncomeUsd: d.netIncome == null ? null : Math.round(d.netIncome * (FX[d.currency] ?? 1)),
    yield: yieldPct,
    ...(yieldCalculated ? { yieldCalculated } : {}),
    tenure: d.tenure as Property["tenure"],
    ...(d.wault != null ? { wault: d.wault } : {}),
    ...(d.occupancy != null ? { occupancy: d.occupancy } : {}),
    ...(d.yearBuilt != null ? { yearBuilt: d.yearBuilt } : {}),
    ...(d.tenants ? { tenants: d.tenants } : {}),
    summary: d.summary,
    description: d.description || d.summary,
    highlights: d.highlights,
    images: LIBRARY[asset].map((f) => `/images/properties/${f}`),
    lat: where.lat,
    lng: where.lng,
    locationPrecision: typed ? "street" : "town",
    confidential: raw.confidential === "on",
    status,
    isSample: true,
    listedAt: now.slice(0, 10),
    addedBy: {
      name: admin.name,
      at: now,
      ...(raw.document ? { document: String(raw.document).slice(0, 80) } : {}),
    },
  };

  const c = await getCatalogue();
  c.added = [property, ...c.added];
  if (!(await saveCatalogue(c))) {
    return { error: "The prototype's storage is full (it keeps a few added listings). Remove one under Manage properties, then publish again." };
  }
  refreshAll();
  redirect(`/property/${id}?added=1`);
}
