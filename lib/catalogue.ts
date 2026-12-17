import "server-only";
import { readSigned, writeSigned } from "./signed-cookie";
import type { Property } from "./types";

// The admin's changes to the listings: properties added through "Add property",
// and status / confidentiality changes to existing ones. The JSON data files
// are never edited; these changes are applied on top by lib/properties.ts.
//
// Prototype: a signed cookie, so changes show for everyone signing in on this
// browser, and only a few added properties fit. Production: the properties
// table, with an audit log of who changed what.

export type Override = {
  status?: Property["status"];
  confidential?: boolean;
};

export type Catalogue = {
  added: Property[];
  overrides: Record<string, Override>;
};

const COOKIE = "kf_catalogue";
const SUBJECT = "catalogue";

export async function getCatalogue(): Promise<Catalogue> {
  const saved = await readSigned<Catalogue>(COOKIE, SUBJECT);
  return { added: saved?.added ?? [], overrides: saved?.overrides ?? {} };
}

/** Returns false when the change doesn't fit the demo's cookie storage. */
export async function saveCatalogue(c: Catalogue) {
  return writeSigned(COOKIE, SUBJECT, c, { days: 90 });
}
