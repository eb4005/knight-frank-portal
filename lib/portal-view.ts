// How the portal shows its results: cards (default), a compact list or a map.
// The choice lives in the page address (?view=map) next to the filters, so the
// back button and shared links keep it. Searches from the filters, the region
// switcher or the AI assistant carry it over, so a map stays a map.

export const VIEWS = ["cards", "list", "map"] as const;
export type ViewId = (typeof VIEWS)[number];

export function parseView(v: string | null | undefined): ViewId {
  return VIEWS.includes(v as ViewId) ? (v as ViewId) : "cards";
}

/** Browser only: adds the portal view currently on screen to a /portal link. */
export function withCurrentView(href: string): string {
  if (typeof window === "undefined" || !href.startsWith("/portal")) return href;
  const view = parseView(new URLSearchParams(window.location.search).get("view"));
  if (view === "cards" || !window.location.pathname.startsWith("/portal")) return href;
  const url = new URL(href, window.location.origin);
  if (!url.searchParams.has("view")) url.searchParams.set("view", view);
  return `${url.pathname}${url.search}`.replace(/%2C/g, ",");
}
