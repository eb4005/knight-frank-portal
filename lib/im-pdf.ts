import "server-only";
import {
  clip,
  endPath,
  PDFDocument,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  StandardFonts,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import { formatIncome, formatPrice, formatSize, formatYieldOf, priceLabel } from "./format";
import { assetClassLabel, regionLabel } from "./taxonomy";
import type { Property, User } from "./types";

// Builds a sample Information Memorandum (IM) PDF from a listing's own data.
// In production the IM is the agency's real document, uploaded by staff; this
// stand-in shows the journey (access check → download) with consistent figures.

const NAVY = rgb(0x0b / 255, 0x1f / 255, 0x3a / 255);
const RED = rgb(0xe4 / 255, 0x00 / 255, 0x2b / 255);
const GREY = rgb(0.42, 0.45, 0.5);
const RULE = rgb(0.86, 0.87, 0.89);

const W = 595.28; // A4 in points
const H = 841.89;
const M = 48; // page margin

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

export async function buildImPdf(
  p: Property,
  user: User,
  opts: { origin: string; ndaSignedAt?: string },
) {
  const doc = await PDFDocument.create();
  doc.setTitle(`${p.name}: Information Memorandum (${p.isSample ? "sample" : "prototype"})`);
  doc.setAuthor("Knight Frank (prototype)");
  const page = doc.addPage([W, H]);
  const serif = await doc.embedFont(StandardFonts.TimesRoman);
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const text = (pg: PDFPage, s: string, x: number, y: number, size: number, font: PDFFont, color = NAVY) =>
    pg.drawText(safe(s), { x, y, size, font, color });

  // Header band
  page.drawRectangle({ x: 0, y: H - 72, width: W, height: 72, color: NAVY });
  page.drawRectangle({ x: M, y: H - 48, width: 3, height: 22, color: RED });
  text(page, "Knight Frank", M + 10, H - 44, 18, serif, rgb(1, 1, 1));
  const tag = `INFORMATION MEMORANDUM  ·  ${p.isSample ? "SAMPLE" : "PROTOTYPE"}`;
  text(page, tag, W - M - bold.widthOfTextAtSize(tag, 8), H - 41, 8, bold, rgb(1, 1, 1));

  let y = H - 108;
  text(page, `${p.city}, ${p.country}  ·  ${regionLabel(p.region)}`.toUpperCase(), M, y, 8, bold, GREY);
  y -= 30;
  text(page, p.name, M, y, 24, serif);
  y -= 18;
  text(page, [assetClassLabel(p.assetClass), p.subType, p.strategy].filter(Boolean).join("  ·  "), M, y, 10, sans, GREY);

  // Main photo
  y -= 16;
  try {
    const res = await fetch(new URL(p.images[0], opts.origin));
    if (res.ok) {
      const img = await doc.embedJpg(await res.arrayBuffer());
      const h = 190;
      const w = W - 2 * M;
      const scale = Math.max(w / img.width, h / img.height);
      // Fill the frame and crop the overflow (like CSS object-fit: cover).
      page.pushOperators(pushGraphicsState(), rectangle(M, y - h, w, h), clip(), endPath());
      page.drawImage(img, {
        x: M + (w - img.width * scale) / 2,
        y: y - h + (h - img.height * scale) / 2,
        width: img.width * scale,
        height: img.height * scale,
      });
      page.pushOperators(popGraphicsState());
      y -= h;
    }
  } catch {
    // The IM still works without the photo.
  }

  // Key figures
  y -= 22;
  const figures: [string, string][] = [
    [priceLabel(p), formatPrice(p)],
    [p.incomeType === "noi" ? "Net operating income" : p.incomeType === "rent" ? "Rent p.a." : "Net income p.a.", formatIncome(p)],
    [p.yieldCalculated ? "Gross yield (calc.)" : "Net initial yield", formatYieldOf(p)],
    [p.sizeBasis ? `Size (${p.sizeBasis})` : "Size", formatSize(p) ?? "Not stated"],
    ["Tenure", p.tenure === "leasehold" && p.leaseYearsRemaining ? `Leasehold, ${p.leaseYearsRemaining} yrs` : cap(p.tenure)],
    ["WAULT", p.wault ? `${p.wault} years` : "n/a"],
    ["Occupancy", p.occupancy ? `${p.occupancy}%` : "n/a"],
    [p.keys ? "Keys" : "Year built", p.keys ? String(p.keys) : p.yearBuilt ? String(p.yearBuilt) : "n/a"],
  ];
  const colW = (W - 2 * M) / 4;
  figures.forEach(([label, value], i) => {
    const x = M + (i % 4) * colW;
    const rowY = y - Math.floor(i / 4) * 42;
    text(page, label.toUpperCase(), x, rowY, 7, bold, GREY);
    text(page, value, x, rowY - 16, 13, serif, i === 2 ? RED : NAVY);
  });
  y -= 84;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: RULE });

  // Narrative
  const section = (title: string, body: string[], bullets = false) => {
    y -= 22;
    text(page, title.toUpperCase(), M, y, 8, bold, GREY);
    y -= 15;
    for (const para of body) {
      const lines = wrap(para, sans, 9.5, W - 2 * M - (bullets ? 12 : 0));
      lines.forEach((line, k) => {
        if (bullets && k === 0) text(page, "•", M, y, 9.5, sans, RED);
        text(page, line, M + (bullets ? 12 : 0), y, 9.5, sans, rgb(0.15, 0.17, 0.2));
        y -= 13.5;
      });
      y -= bullets ? 2 : 4;
    }
  };
  section("Investment summary", [p.summary, p.description]);
  section("Key investment highlights", p.highlights, true);
  if (p.tenants) section("Tenancy", [p.tenants]);

  // Footer
  page.drawLine({ start: { x: M, y: 66 }, end: { x: W - M, y: 66 }, thickness: 0.6, color: RULE });
  const issued = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const footer = [
    `Prepared for ${user.name}, ${user.organisation}  ·  Issued ${issued}${
      opts.ndaSignedAt ? "  ·  Confidential: released under NDA" : ""
    }`,
    p.isSample
      ? "Sample document for the Knight Frank investment portal prototype. The property and all figures are fictional sample data."
      : `Prototype IM generated from the Knight Frank Private Office Commercial Opportunity Tracker, October 2024 (page ${p.source?.page}). Figures as published.`,
  ];
  footer.forEach((line, k) => text(page, line, M, 50 - k * 12, 7, sans, GREY));

  return doc.save();
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
