import { recordActivity } from "@/lib/activity";
import { getCurrentUser } from "@/lib/auth";
import { canSeeDetails, getNdas } from "@/lib/nda";
import { getProperty } from "@/lib/properties";

// Records an investor's view or save for their advisor's activity feed.
// Called from the browser with fetch (not a server action, so the page isn't
// re-rendered). Only investors are tracked, and only deals they can see.
const TYPES = ["view", "save", "unsave"] as const;

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  if (user.role !== "investor") return new Response(null, { status: 204 });

  const body = (await req.json().catch(() => null)) as { type?: string; propertyId?: string } | null;
  const type = TYPES.find((t) => t === body?.type);
  const p = typeof body?.propertyId === "string" ? await getProperty(body.propertyId) : undefined;
  if (!type || !p) return new Response(null, { status: 400 });
  if (!canSeeDetails(user, p, await getNdas(user))) return new Response(null, { status: 204 });

  await recordActivity(user.id, type, p.id);
  return new Response(null, { status: 204 });
}
