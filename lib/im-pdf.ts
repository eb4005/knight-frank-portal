import "server-only";
import { clip, endPath, popGraphicsState, pushGraphicsState, rectangle } from "pdf-lib";
import { formatIncome, formatPrice, formatSize, formatYieldOf, priceLabel } from "./format";
import { brandedPdf, CONTENT_TOP, GREEN, GREY, INK, MARGIN as M, PAGE_WIDTH as W, RED, RULE } from "./pdf-brand";
import { assetClassLabel, regionLabel } from "./taxonomy";
import type { Property, User } from "./types";

// Builds a sample Information Memorandum (IM) PDF from a listing's own data.
// In production the IM is the agency's real document, uploaded by staff; this
// stand-in shows the journey (access check → download) with consistent figures.
// The logo, header, footer and page numbers come from lib/pdf-brand.ts.

export async function buildImPdf(
  p: Property,
  user: User,
  opts: { origin: string; ndaSignedAt?: string },
) {
  const issued = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const pdf = await brandedPdf({
    title: `${p.name}: Information Memorandum (prototype)`,
    footer: [
      `Prepared for ${user.name}, ${user.organisation}  ·  Issued ${issued}${
        opts.ndaSignedAt ? "  ·  Confidential: released under NDA" : ""
      }`,
      p.isSample
        ? "Illustrative document for the Knight Frank investment portal prototype. The property and its figures are illustrative."
        : `Prototype IM generated from the Knight Frank Private Office Commercial Opportunity Tracker, October 2024 (page ${p.source?.page}). Figures as published.`,
    ],
  });
  const { doc, serif, sans, bold, text, wrap } = pdf;
  const page = pdf.page();

  let y = CONTENT_TOP;
  const tag = "INFORMATION MEMORANDUM  ·  PROTOTYPE";
  text(`${p.city}, ${p.country}  ·  ${regionLabel(p.region)}`.toUpperCase(), M, y, 8, bold, GREY);
  text(tag, W - M - bold.widthOfTextAtSize(tag, 8), y, 8, bold, GREY);
  y -= 30;
  // Long names wrap instead of running off the page.
  for (const line of wrap(p.name, serif, 24, W - 2 * M)) {
    text(line, M, y, 24, serif, INK);
    y -= 26;
  }
  y += 8;
  text([assetClassLabel(p.assetClass), p.subType, p.strategy].filter(Boolean).join("  ·  "), M, y, 10, sans, GREY);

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
    text(label.toUpperCase(), x, rowY, 7, bold, GREY);
    text(value, x, rowY - 16, 13, serif, GREEN);
  });
  y -= 84;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: RULE });

  // Narrative: continues on a new branded page when it reaches the footer.
  const section = (title: string, body: string[], bullets = false) => {
    y = pdf.room(y - 24, 40);
    text(title, M, y, 13, serif, INK);
    y -= 17;
    for (const para of body) {
      const lines = wrap(para, sans, 9.5, W - 2 * M - (bullets ? 12 : 0));
      lines.forEach((line, k) => {
        y = pdf.room(y);
        if (bullets && k === 0) text("•", M, y, 9.5, sans, RED);
        text(line, M + (bullets ? 12 : 0), y, 9.5, sans, INK);
        y -= 13.5;
      });
      y -= bullets ? 2 : 4;
    }
  };
  section("Investment summary", [p.summary, p.description]);
  if (p.highlights.length) section("Key investment highlights", p.highlights, true);
  if (p.tenants) section("Tenancy", [p.tenants]);

  return pdf.save();
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
