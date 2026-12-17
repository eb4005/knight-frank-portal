import { extractDraft, pdfText } from "@/lib/admin/extract";
import { filledFields } from "@/lib/admin/draft";
import { getCurrentUser } from "@/lib/auth";

// Admin only: upload a brochure / IM (PDF) and get a draft listing back to
// review. Nothing is saved here; publishing is a separate, reviewed step.

const MAX_BYTES = 8 * 1024 * 1024;

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Please sign in." }, { status: 401 });
  if (user.role !== "admin") return Response.json({ error: "Admins only." }, { status: 403 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Choose a PDF to upload." }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "The PDF is over 8 MB." }, { status: 413 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  // Check the file really is a PDF ("%PDF" at the start), not just named .pdf.
  if (String.fromCharCode(...bytes.slice(0, 4)) !== "%PDF") {
    return Response.json({ error: "That file isn't a PDF." }, { status: 415 });
  }

  let text: string, pages: number, truncated: boolean;
  try {
    ({ text, pages, truncated } = await pdfText(bytes));
  } catch {
    return Response.json({ error: "The PDF couldn't be read. Try another file, or fill in the form." }, { status: 422 });
  }
  if (text.trim().length < 40) {
    return Response.json(
      { error: "No text found in this PDF (it may be scanned images). Fill in the form instead." },
      { status: 422 },
    );
  }

  const { draft, source } = await extractDraft(text);
  return Response.json({
    draft,
    source,
    filled: filledFields(draft),
    pages,
    truncated,
    document: file.name.slice(0, 80),
  });
}
