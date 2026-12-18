import { ADVISOR_TZ, TIME_ZONES, zoneLabel } from "@/lib/time";
import type { ContactDetails } from "./state";

// The details of a call or viewing request, collected over several messages
// ("tomorrow afternoon" … "at 3 PM Dubai time" … "yes"), and plain yes / no
// answers to a pending request.

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Other names for the zones we list ("UAE time", "GST", "UK time"…). */
const ZONE_WORDS: [string, RegExp][] = [
  // "Paris / Madrid / Berlin" → any of the three
  ...TIME_ZONES.map((z): [string, RegExp] => {
    const city = z.label.toLowerCase().split(" / ").join("|");
    return [z.id, new RegExp(`\\b(${city})('s)? time\\b|(\\d ?(am|pm|a\\.m\\.|p\\.m\\.)?|:\\d\\d|noon|midday),? (in )?\\(?(${city})\\b`)];
  }),
  ["Asia/Dubai", /\b(uae|gst|gulf) time\b|\bgst\b/],
  ["Europe/London", /\b(uk|gmt|bst|british) time\b|\b(gmt|bst)\b/],
  ["America/New_York", /\b(est|edt|eastern)( time)?\b/],
  ["Asia/Riyadh", /\b(saudi|ksa) time\b/],
];

/** "Yes", "go ahead", "sounds good": agreeing, with nothing else asked. Politeness on
 * its own ("perfect", "great", "ok", "thanks") is not a go-ahead: it never sends anything. */
export function isYes(message: string) {
  return /^((ok(ay)?|great|perfect|thanks)[ ,!.]+)?(yes|yeah|yep|yup|sure|go ahead|please do|do it|send it|save it|remove it|confirm(ed)?|that works|sounds good|absolutely|of course)([ ,!.]+(please|thanks|thank you|send it|save it|remove it|go ahead|do it|confirm|ok))*[ !.]*$/i.test(message.trim());
}

/** "No", "cancel", "never mind": declining, with nothing else asked. */
export function isNo(message: string) {
  return /^(no|nope|nah|cancel( it)?|don'?t|do not|never ?mind|not now|stop|forget it)([ ,!.]+(thanks|thank you|thank you anyway|cancel it|not now|don'?t send it))*[ !.]*$/i.test(message.trim());
}

/** Today's date (YYYY-MM-DD) in a time zone, shifted by `days`. */
function dateIn(tz: string, days = 0, from = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(from);
  const d = new Date(`${parts}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The details this message adds; fields it doesn't mention are left out. */
export function readDetails(message: string, now = new Date(), zoneHint?: string): Partial<ContactDetails> {
  const t = ` ${message.toLowerCase().replace(/\s+/g, " ")} `;
  const out: Partial<ContactDetails> = {};

  // "The hotel in Dubai" names a place; "Dubai time", "3 pm Dubai" and "10:30 in London" name a zone.
  const tz = ZONE_WORDS.find(([, re]) => re.test(t))?.[0];
  if (tz) out.tz = tz;
  const zone = tz ?? zoneHint ?? ADVISOR_TZ;

  if (/\bday after tomorrow\b/.test(t)) Object.assign(out, { day: "the day after tomorrow", date: dateIn(zone, 2, now) });
  else if (/\btomorrow\b/.test(t)) Object.assign(out, { day: "tomorrow", date: dateIn(zone, 1, now) });
  else if (/\b(today|tonight|this (morning|afternoon|evening))\b/.test(t)) Object.assign(out, { day: "today", date: dateIn(zone, 0, now) });
  else {
    const wd = t.match(/\b(next |this |on )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
    const dm = t.match(/\b(\d{1,2})(?:st|nd|rd|th)? (?:of )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/);
    if (wd) {
      const today = new Date(`${dateIn(zone, 0, now)}T12:00:00Z`).getUTCDay();
      // The coming weekday (never today: "Monday" said on a Monday means next week).
      const ahead = (WEEKDAYS.indexOf(wd[2]) - today + 7) % 7 || 7;
      const name = wd[2][0].toUpperCase() + wd[2].slice(1);
      Object.assign(out, { day: name, date: dateIn(zone, ahead, now) });
    } else if (dm) {
      const year = Number(dateIn(zone, 0, now).slice(0, 4));
      const month = MONTHS.indexOf(dm[2]) + 1;
      let date = `${year}-${String(month).padStart(2, "0")}-${dm[1].padStart(2, "0")}`;
      if (date < dateIn(zone, 0, now)) date = `${year + 1}${date.slice(4)}`;
      Object.assign(out, { day: `${Number(dm[1])} ${dm[2][0].toUpperCase()}${dm[2].slice(1)}`, date });
    }
  }

  const part = t.match(/\b(morning|afternoon|evening|tonight)\b/)?.[1];
  if (part) out.dayPart = part === "tonight" ? "evening" : (part as ContactDetails["dayPart"]);

  const clock = t.match(/\b(\d{1,2})(?:[:.](\d{2}))? ?(am|pm|a\.m\.|p\.m\.)(?![a-z])|\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/);
  if (clock) {
    let h = Number(clock[1] ?? clock[4]);
    const m = clock[2] ?? clock[5] ?? "00";
    const ampm = clock[3]?.replace(/\./g, "");
    if (ampm === "pm" && h < 12) h += 12;
    if (ampm === "am" && h === 12) h = 0;
    if (h <= 23) out.time = `${String(h).padStart(2, "0")}:${m}`;
  } else if (/\b(noon|midday)\b/.test(t)) out.time = "12:00";
  return out;
}

/** True when the message gives any detail of when (or in which zone) to meet. */
export const hasDetails = (d: Partial<ContactDetails>) => !!(d.day || d.dayPart || d.time || d.tz);

/**
 * True when the message is nothing but a time for a call ("tomorrow at 3 pm
 * Dubai time", "make it Monday instead"), so it can't be a new question.
 */
export function isOnlyDetails(message: string) {
  if (!hasDetails(readDetails(message))) return false;
  const rest = message
    .toLowerCase()
    .replace(/\b\d{1,2}(?:[:.]\d{2})? ?(?:am|pm|a\.m\.|p\.m\.)(?![a-z])|\b\d{1,2}[:.]\d{2}\b/g, " ")
    .replace(/\b\d{1,2}(?:st|nd|rd|th)? (?:of )?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/g, " ")
    .replace(new RegExp(`\\b(${[...WEEKDAYS, ...TIME_ZONES.flatMap((z) => z.label.toLowerCase().split(" / "))].join("|")})\\b`, "g"), " ")
    .replace(/\b(day after tomorrow|tomorrow|today|tonight|morning|afternoon|evening|noon|midday|time|uae|gst|gulf|uk|gmt|bst|british|est|edt|eastern|saudi|ksa)\b/g, " ")
    .replace(/\b(can|could|would|we|you|i|i'm|am|is|it|do|make|change|move|instead|how|what|about|at|on|in|the|for|around|by|say|let's|lets|please|maybe|works?|better|free|prefer|to|then|and|or|next|this|that|of|be|good|fine|suits?|me|ok|okay|no|yes|sorry|actually|thanks?)\b/g, " ");
  return !/[a-z0-9]/.test(rest.replace(/'s\b/g, ""));
}

/** Adds new details to earlier ones; a time on its own keeps the day already given. */
export function mergeDetails(prev: ContactDetails, next: Partial<ContactDetails>, now = new Date()): ContactDetails {
  const merged = { ...prev, ...Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)) } as ContactDetails;
  // A zone given after the day ("tomorrow" … "Dubai time"): work the date out again in that zone.
  if (next.tz && !next.day && prev.day) {
    const again = readDetails(prev.day, now, next.tz);
    if (again.date) merged.date = again.date;
  }
  return merged;
}

/** "tomorrow afternoon at 15:00 (Dubai time)" */
export function describeWhen(d: ContactDetails) {
  const bits = [d.day, d.dayPart, d.time && `at ${d.time}`].filter(Boolean).join(" ");
  if (!bits) return "";
  return d.tz ? `${bits} (${zoneLabel(d.tz)} time)` : bits;
}
