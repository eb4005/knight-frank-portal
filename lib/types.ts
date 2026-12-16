import type { AssetClassId, RegionId } from "./taxonomy";

export type Role = "investor" | "advisor" | "admin";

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
