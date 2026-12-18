import type { Filters, Listing } from "@/lib/filters";
import type { RegionId } from "@/lib/taxonomy";

// Where things are. Two jobs:
//  - recognise any country by name, so one with no listings is answered
//    honestly instead of being ignored;
//  - keep region, country and city filters from contradicting each other.
// Cities and countries come only from deals this user may see in full: a
// confidential deal's location never gets in here.

export type Places = {
  /** Lower-case city → where it is. */
  cities: Map<string, { name: string; country: string; region: RegionId }>;
  /** Country with at least one open deal → its region. */
  countries: Map<string, RegionId>;
};

export const NO_PLACES: Places = { cities: new Map(), countries: new Map() };

export function placesOf(listings: Listing[]): Places {
  const out: Places = { cities: new Map(), countries: new Map() };
  for (const l of listings) {
    if (l.locked) continue;
    const { city, country, region } = l.property;
    out.cities.set(city.toLowerCase(), { name: city, country, region });
    out.countries.set(country, region);
  }
  return out;
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]+/g, " ").trim();

const ALIASES: Record<string, string> = {
  uae: "United Arab Emirates", "u a e": "United Arab Emirates", emirates: "United Arab Emirates", ksa: "Saudi Arabia", holland: "Netherlands", "the netherlands": "Netherlands",
  uk: "United Kingdom", britain: "United Kingdom", "great britain": "United Kingdom", england: "United Kingdom", scotland: "United Kingdom", wales: "United Kingdom",
  us: "United States", usa: "United States", america: "United States", "czech republic": "Czechia", turkey: "Türkiye", "hong kong": "Hong Kong", macau: "Macao",
  korea: "South Korea", myanmar: "Myanmar (Burma)", burma: "Myanmar (Burma)",
};

/** Every country's English name, from the runtime's own list (no data file to keep). */
const COUNTRIES: Map<string, string> = (() => {
  const out = new Map<string, string>();
  const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const notCountries = new Set(["EU", "EZ", "UN", "ZZ", "QO", "XA", "XB", "AC", "CP", "CQ", "DG", "EA", "IC", "TA", "UM", "AQ"]);
  for (const a of letters) {
    for (const b of letters) {
      if (notCountries.has(a + b)) continue;
      const name = names.of(a + b)?.replace(/ SAR China$/, "");
      if (name) out.set(plain(name), name);
    }
  }
  for (const [k, v] of Object.entries(ALIASES)) out.set(k, v);
  return out;
})();

/** "holland" → "Netherlands"; undefined when it isn't a country. */
export const countryName = (text: string): string | undefined => COUNTRIES.get(plain(text));

/** The UK and the USA are regions of their own in the portal. */
const AS_REGION = new Set(["United Kingdom", "United States"]);
const DETECT_RE = new RegExp(
  `\\b(${[...COUNTRIES.keys()]
    .filter((k) => k !== "korea" && !AS_REGION.has(COUNTRIES.get(k)!))
    .sort((a, b) => b.length - a.length)
    .map((k) => k.replace(/ /g, "[ .-]+"))
    .join("|")})\\b`,
  "g",
);
const LEFT_OUT = /\b(not|outside|excluding|exclude|except|other than|apart from|anywhere but|but not|no|without)\s+(for\s+|of\s+|in\s+|the\s+)*$/;

/** Countries named in free text, split into wanted and left out ("not in Germany"). UK and USA count as regions. */
export function countriesIn(text: string): { wanted: string[]; excluded: string[] } {
  const t = text.toLowerCase();
  const wanted = new Set<string>();
  const excluded = new Set<string>();
  let prev: { out: boolean; end: number } | null = null;
  for (const m of t.matchAll(DETECT_RE)) {
    const name = countryName(m[1]);
    if (!name) continue;
    const listed: boolean = !!prev && /^\s*(,|and|or|nor)\s+(the\s+|in\s+)*$/.test(t.slice(prev.end, m.index));
    const out: boolean = listed ? prev!.out : LEFT_OUT.test(t.slice(Math.max(0, m.index - 30), m.index));
    (out ? excluded : wanted).add(name);
    prev = { out, end: m.index + m[0].length };
  }
  return { wanted: [...wanted], excluded: [...excluded] };
}

/**
 * Removes a place filter that contradicts a newer one. `set` is what the
 * message itself asked for, so "what about Dubai?" replaces Europe, and "now
 * hotels in Asia" replaces Dubai.
 */
export function coherentPlaces(f: Filters, set: Partial<Filters>, places: Places) {
  // A country typed as a keyword is a country filter.
  const asCountry = set.q && !places.cities.has(f.q.toLowerCase()) ? countryName(f.q) : undefined;
  if (asCountry && !AS_REGION.has(asCountry)) {
    f.q = "";
    f.countries = [asCountry];
  }
  const city = f.q ? places.cities.get(f.q.toLowerCase()) : undefined;
  if (city) {
    const regionClash = f.regions.length > 0 && !f.regions.includes(city.region);
    const countryClash = f.countries.length > 0 && !f.countries.includes(city.country);
    if (set.q !== undefined) {
      if (regionClash) f.regions = [];
      if (countryClash) f.countries = [];
    } else if (regionClash || countryClash) f.q = "";
  }
  const inRegions = (c: string) => {
    const r = places.countries.get(c);
    return r != null && f.regions.includes(r);
  };
  if (f.countries.length && f.regions.length && places.countries.size && !f.countries.every(inRegions)) f.regions = [];
}

/** The open countries left once some are excluded, within the regions searched. */
export function withoutCountries(f: Filters, excluded: string[], places: Places): string[] {
  const scope = f.countries.length
    ? f.countries
    : [...places.countries]
        .filter(([, r]) => !f.regions.length || f.regions.includes(r))
        .map(([c]) => c)
        .sort();
  return scope.filter((c) => !excluded.includes(c));
}
