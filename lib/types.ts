import type { AssetClassId, RegionId } from "./taxonomy";

export type Role = "investor" | "advisor" | "admin";

export type Currency =
  | "USD" | "EUR" | "GBP" | "AED" | "SAR" | "SGD" | "HKD" | "JPY"
  | "AUD" | "ZAR" | "KES" | "INR" | "BRL" | "CAD" | "MXN";

export type Tenure = "freehold" | "leasehold";

/**
 * One investment opportunity: the app's fixed data format.
 * The real Knight Frank dataset is converted into exactly this shape by an
 * import script, so no page code changes when it arrives.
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
  /** Floor area in square metres. */
  size: number;
  /** GLA for retail/industrial, NLA for offices, GIA otherwise. */
  sizeBasis: "GLA" | "NLA" | "GIA";
  /** Hotels only: number of rooms. */
  keys?: number;
  /** Asking price in the listing currency (whole units). */
  price: number;
  currency: Currency;
  /** Price converted at the fixed demo FX rates, used for cross-currency filtering. */
  priceUsd: number;
  /** Net operating income per year in the listing currency. 0 for development opportunities. */
  netIncome: number;
  netIncomeUsd: number;
  /** Net initial yield in %. null for development opportunities (no income yet). */
  yield: number | null;
  tenure: Tenure;
  /** Leasehold only: years left on the ground lease. */
  leaseYearsRemaining?: number;
  /** Weighted average unexpired lease term, years. */
  wault?: number;
  /** Occupancy %. */
  occupancy?: number;
  yearBuilt?: number;
  tenants?: string;
  /** Investment strategy profile. "Development" = no income yet. */
  strategy: "Core" | "Core-plus" | "Value-add" | "Development";
  summary: string;
  description: string;
  highlights: string[];
  images: string[];
  lat: number;
  lng: number;
  confidential: boolean;
  status: "active" | "under-offer" | "archived";
  /** true = fictional, shown with a "Sample data" label. */
  isSample: boolean;
  listedAt: string;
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
