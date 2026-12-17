/** Tell the server about a view or save, for the advisor's activity feed. Fire and forget. */
export function track(type: "view" | "save" | "unsave", propertyId: string) {
  fetch("/api/activity", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, propertyId }),
    keepalive: true,
  }).catch(() => {
    // tracking is never allowed to break the page
  });
}
