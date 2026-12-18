import { recordActivity } from "@/lib/activity";
import { getCurrentUser } from "@/lib/auth";
import { buildImPdf } from "@/lib/im-pdf";
import { canSeeDetails, getNdas } from "@/lib/nda";
import { getProperty } from "@/lib/properties";

// Download the Information Memorandum. The same access rule as the detail
// page: confidential IMs only after the investor has signed the NDA.
// `?view` opens it in the browser instead; both are recorded as IM access.
export async function GET(req: Request, ctx: RouteContext<"/property/[id]/im">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Please sign in", { status: 401 });

  const { id } = await ctx.params;
  const p = await getProperty(id);
  if (!p || p.status === "archived") return new Response("Not found", { status: 404 });

  const ndas = await getNdas(user);
  if (!canSeeDetails(user, p, ndas)) {
    return new Response("An NDA is required for this document", { status: 403 });
  }

  if (user.role === "investor") await recordActivity(user.id, "im", p.id);
  const pdf = await buildImPdf(p, user, {
    origin: new URL(req.url).origin,
    ndaSignedAt: ndas[p.id],
  });
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${new URL(req.url).searchParams.has("view") ? "inline" : "attachment"}; filename="Knight-Frank-IM-${p.id}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
