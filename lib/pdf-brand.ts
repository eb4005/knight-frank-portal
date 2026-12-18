import "server-only";
import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from "pdf-lib";
import { LOGO_HEIGHT, LOGO_SHAPES } from "./logo-shapes";

// The look shared by every PDF the portal creates: white pages, the red Knight
// Frank logo top left (drawn as vectors inside the file, so it needs no
// internet and prints sharply), "Capital Access" top right, a fine divider, and
// the disclosures and page number at the foot of every page.

const hex = (h: string) => rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4), 16) / 255);
export const INK = hex("202320");
export const RED = hex("d0103a"); // the same crimson as the logo on screen
export const GREEN = hex("103b2e");
export const GREY = hex("6b706b");
export const RULE = hex("dcdcd6");

export const PAGE_WIDTH = 595.28; // A4 in points
export const PAGE_HEIGHT = 841.89;
export const MARGIN = 48;
/** First line of content, below the header on every page. */
export const CONTENT_TOP = PAGE_HEIGHT - 108;
/** Content stops here; the footer is below. */
const CONTENT_BOTTOM = 84;

/** The standard PDF fonts only cover Western European characters. */
const safe = (s: string) =>
  s
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=")
    .replace(/[^\x20-\x7E\xA0-\xFF€–—‘’“”•…\n]/g, "");

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  for (const para of safe(text).split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > width && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

export async function brandedPdf({ title, footer }: { title: string; footer: string[] }) {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setAuthor("Knight Frank (prototype)");
  const serif = await doc.embedFont(StandardFonts.TimesRoman);
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let current: PDFPage;

  function addPage() {
    current = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    const height = 34;
    const scale = height / LOGO_HEIGHT;
    // The artwork has 20 units of empty space on its left; pull it onto the margin.
    for (const d of LOGO_SHAPES) current.drawSvgPath(d, { x: MARGIN - 20 * scale, y: PAGE_HEIGHT - 28, scale, color: RED, borderWidth: 0 });
    const name = "Capital Access";
    current.drawText(name, { x: PAGE_WIDTH - MARGIN - serif.widthOfTextAtSize(name, 13), y: PAGE_HEIGHT - 50, size: 13, font: serif, color: INK });
    rule(PAGE_HEIGHT - 76);
    return current;
  }
  function rule(y: number) {
    current.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_WIDTH - MARGIN, y }, thickness: 0.6, color: RULE });
  }
  addPage();

  return {
    doc,
    serif,
    sans,
    bold,
    wrap,
    rule,
    page: () => current,
    text: (s: string, x: number, y: number, size: number, font: PDFFont, color = INK) =>
      current.drawText(safe(s), { x, y, size, font, color }),
    /** Returns y, or the top of a new page when fewer than `needed` points are left. */
    room(y: number, needed = 0) {
      if (y - needed >= CONTENT_BOTTOM) return y;
      addPage();
      return CONTENT_TOP;
    },
    /** Adds the footer and "Page 1 of 2" to every page, then returns the file. */
    save() {
      const pages = doc.getPages();
      pages.forEach((pg, i) => {
        current = pg;
        rule(66);
        footer.forEach((line, k) => pg.drawText(safe(line), { x: MARGIN, y: 50 - k * 12, size: 7, font: sans, color: GREY }));
        const n = `Page ${i + 1} of ${pages.length}`;
        pg.drawText(n, { x: PAGE_WIDTH - MARGIN - sans.widthOfTextAtSize(n, 7), y: 50, size: 7, font: sans, color: GREY });
      });
      return doc.save();
    },
  };
}
