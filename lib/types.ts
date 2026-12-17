import type { AssetClassId, RegionId } from "./taxonomy";

export type Role = "investor" | "advisor" | "admin";

export type Currency =
  | "USD" | "EUR" | "GBP" | "AED" | "SAR" | "SGD" | "HKD" | "JPY"
  | "AUD" | "ZAR" | "KES" | "INR" | "BRL" | "CAD" | "MXN";

export type Tenure = "freehold" | "leasehold";

/**
 * One investment opportunity: the app's fixed data format.
 * Two sources are converted into this shape: the real Knight Frank UK listings
 * (scripts/import-kf-tracker.mjs) and the fictional sample listings for the
 * other regions (scripts/build-sample-data.mjs).
 *
 * Figures a listing does not publish are null and shown as "Not stated",
 * never estimated.
 */
export type Property = {
  id: string;
  name: string;
  city: string;
  country: string;
  region: RegionId;
  assetClass: AssetClassId;
  /** e.g. "Logistics warehouse", "Data centre", "Shopping centre". */
  subType: string;
  /** Street or area, where the source gives one. */
  address?: string;
  /** Floor area in square metres. null when not published as a floor area (e.g. "193 beds"). */
  size: number | null;
  /** The published figure in sq ft (UK listings), shown instead of sq m. */
  sizeSqft?: number;
  /** Measurement basis, where known. NSA = net sales area (residential). */
  sizeBasis?: "GLA" | "NLA" | "GIA" | "NSA";
  /** Hotels only: number of rooms. */
  keys?: number;
  /** Price in the listing currency (whole units). null = price on application. */
  price: number | null;
  /** asking (default), guide (auction or "guiding"), poa (on application), sold. */
  priceType?: "asking" | "guide" | "poa" | "sold";
  /** Published price per sq ft, where given. */
  pricePsf?: number;
  currency: Currency;
  /** Price converted at the fixed demo FX rates, used for cross-currency filtering. */
  priceUsd: number | null;
  /** Income per year in the listing currency. null when not published or no income yet. */
  netIncome: number | null;
  netIncomeUsd: number | null;
  /** rent = passing rent (default); noi = net operating income (shopping centres). */
  incomeType?: "rent" | "noi";
  /** Net initial yield in %. null when not published and it cannot be calculated. */
  yield: number | null;
  /** true = no yield was published; this one is income ÷ price, before purchaser's costs. */
  yieldCalculated?: boolean;
  tenure: Tenure;
  /** Leasehold only: years left on the ground lease. */
  leaseYearsRemaining?: number;
  /** Weighted average unexpired lease term, years. */
  wault?: number;
  /** Occupancy %. */
  occupancy?: number;
  yearBuilt?: number;
  tenants?: string;
  /** Investment strategy profile (sample data only; the KF tracker does not state one). */
  strategy?: "Core" | "Core-plus" | "Value-add" | "Development";
  summary: string;
  description: string;
  highlights: string[];
  images: string[];
  /** e.g. "Architect's CGI", shown on the photo. */
  imageCaption?: string;
  lat: number;
  lng: number;
  /** How exact the map pin is: a geocoded postcode, a street, or only the town. */
  locationPrecision?: "postcode" | "street" | "town";
  confidential: boolean;
  status: "active" | "under-offer" | "archived";
  /** true = fictional, shown with a "Sample data" label. */
  isSample: boolean;
  /** Real listings: marked "Knight Frank sale" in the source document. */
  knightFrankSale?: boolean;
  /** Real listings: where the figures come from. */
  source?: { document: string; page: number; alsoOnPage?: number };
  listedAt: string;
  /** Listings added through the admin's "Add property" form. */
  addedBy?: { name: string; at: string; document?: string };
};

/** An investor's stated preferences: drives recommendations and "fits your mandate" notes. */
export type Mandate = {
  regions: RegionId[];
  assetClasses: AssetClassId[];
  /** Deal size range, in millions of `currency`. */
  dealSizeMin?: number;
  dealSizeMax?: number;
  currency: "EUR" | "GBP" | "USD";
  minYield?: number;
  freeholdOnly?: boolean;
  strategy?: string;
};

/** A user as stored in data/users.json (server only: includes the password hash). */
export type UserRecord = {
  id: string;
  email: string;
  passwordHash: string;
  role: Role;
  name: string;
  title: string;
  organisation: string;
  /** Investors: the id of their Knight Frank advisor. */
  advisorId?: string;
  /** Advisors: phone shown to their clients. */
  phone?: string;
  mandate?: Mandate;
};

/** The safe subset of a user that pages and the browser may see. */
export type User = Omit<UserRecord, "passwordHash">;
