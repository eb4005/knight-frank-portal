import { getCurrentUser } from "@/lib/auth";
import { getNdas } from "@/lib/nda";
import { buildNdaRecordPdf } from "@/lib/nda-pdf";
import { getProperty } from "@/lib/properties";
import { getStaffReview, ndaKey } from "@/lib/staff-review";

// The signed-in investor's own NDA signature record. Anyone who hasn't signed
// this deal's NDA gets the same 404 whether or not the deal exists.
export async function GET(req: Request, ctx: RouteContext<"/property/[id]/nda">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Please sign in", { status: 401 });

  const { id } = await ctx.params;
  const signedAt = user.role === "investor" ? (await getNdas(user))[id] : undefined;
  const p = signedAt ? await getProperty(id) : null;
  if (!signedAt || !p || p.status === "archived") return new Response("Not found", { status: 404 });

  const pdf = await buildNdaRecordPdf(p, user, { signedAt, confirmedAt: (await getStaffReview()).ndaConfirmed[ndaKey(user.id, id)] });
  const view = new URL(req.url).searchParams.has("view");
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${view ? "inline" : "attachment"}; filename="Knight-Frank-NDA-Record-${p.id}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
