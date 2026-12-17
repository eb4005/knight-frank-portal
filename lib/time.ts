// Time-zone helpers with no library: meetings are stored as UTC instants plus
// the IANA zone they were requested in, and shown in each person's zone.

export const TIME_ZONES = [
  { id: "Europe/London", label: "London" },
  { id: "Asia/Dubai", label: "Dubai" },
  { id: "Europe/Paris", label: "Paris / Madrid / Berlin" },
  { id: "Asia/Riyadh", label: "Riyadh" },
  { id: "Asia/Singapore", label: "Singapore" },
  { id: "Asia/Hong_Kong", label: "Hong Kong" },
  { id: "Asia/Tokyo", label: "Tokyo" },
  { id: "Australia/Sydney", label: "Sydney" },
  { id: "America/New_York", label: "New York" },
] as const;

/** Knight Frank advisors in this prototype work from London. */
export const ADVISOR_TZ = "Europe/London";

export function isTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function zoneLabel(tz: string) {
  return TIME_ZONES.find((z) => z.id === tz)?.label ?? tz.split("/").pop()!.replace(/_/g, " ");
}

/** Offset of `tz` from UTC at instant `ms`, in milliseconds (e.g. Dubai = +4h). */
function offsetAt(ms: number, tz: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date(ms))
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/**
 * "2026-12-20" + "15:00" in "Asia/Dubai" → the UTC instant (ISO). Handles
 * daylight saving by re-checking the offset at the result. Returns null for a
 * malformed date or time, or a wall time that doesn't exist (a DST gap).
 */
export function zonedToUtc(date: string, time: string, tz: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t || !isTimeZone(tz)) return null;
  const wall = Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]);
  let ms = wall - offsetAt(wall, tz);
  ms = wall - offsetAt(ms, tz);
  // Check it round-trips (rejects 31 Feb and times skipped by DST).
  const back = new Date(ms + offsetAt(ms, tz));
  if (back.getUTCHours() !== +t[1] || back.getUTCMinutes() !== +t[2] || back.getUTCDate() !== +d[3]) return null;
  return new Date(ms).toISOString();
}

/** "Sun 20 Dec, 15:00 GST" in the given zone. */
export function formatInZone(iso: string, tz: string) {
  return new Date(iso).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: tz,
    timeZoneName: "short",
  });
}

/** "20 Dec, 15:00 Dubai · 20 Dec, 11:00 London": both sides of a meeting, zones explicit. */
export function bothZones(iso: string, tz: string, otherTz = ADVISOR_TZ) {
  const one = (zone: string) =>
    `${new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: zone })} ${zoneLabel(zone)}`;
  return tz === otherTz ? one(tz) : `${one(tz)} · ${one(otherTz)}`;
}
