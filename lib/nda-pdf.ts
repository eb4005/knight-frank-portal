import "server-only";
import { longDateTime } from "./format";
import { NDA_TERMS, ndaIntro } from "./nda-terms";
import { brandedPdf, CONTENT_TOP, GREEN, GREY, INK, MARGIN as M, PAGE_WIDTH as W } from "./pdf-brand";
import type { Property, User } from "./types";

// A PDF record of an NDA signature, made only from what the portal holds: who
// signed, when, for which deal, the terms shown, and whether Knight Frank has
// confirmed it. It is a record of the signature, not the agreement itself.

export async function buildNdaRecordPdf(p: Property, user: User, nda: { signedAt: string; confirmedAt?: string }) {
  const pdf = await brandedPdf({
    title: `${p.name}: NDA signature record (prototype)`,
    footer: [
      `Issued to ${user.name}, ${user.organisation}  ·  Confidential`,
      "Signature record from the Knight Frank investment portal prototype. Sample terms; not a legally binding agreement.",
    ],
  });
  const { serif, sans, bold, text, wrap } = pdf;
  let y = CONTENT_TOP;
  text("NON-DISCLOSURE AGREEMENT  ·  PROTOTYPE", M, y, 8, bold, GREY);
  y -= 30;
  text("NDA signature record", M, y, 24, serif, INK);
  y -= 32;

  const rows: [string, string][] = [
    ["Opportunity", `${p.name}, ${p.city}, ${p.country}`],
    ["Signed by", user.name],
    ["On behalf of", user.organisation],
    ["Signed on", longDateTime(nda.signedAt)],
    ["How it was signed", "Terms accepted and full name typed, while signed in to the portal"],
    ["Access", "Approved automatically on signing (demo)"],
    ["Knight Frank review", nda.confirmedAt ? `Confirmed ${longDateTime(nda.confirmedAt)}` : "Not yet confirmed"],
  ];
  for (const [label, value] of rows) {
    text(label, M, y, 9.5, sans, GREY);
    for (const line of wrap(value, sans, 10.5, W - 2 * M - 150)) {
      text(line, M + 150, y, 10.5, sans, label === "Signed on" ? GREEN : INK);
      y -= 14;
    }
    pdf.rule(y + 2);
    y -= 14;
  }

  y -= 14;
  text("Terms accepted", M, y, 13, serif, INK);
  y -= 18;
  for (const para of [ndaIntro(user.organisation), ...NDA_TERMS]) {
    for (const line of wrap(para, sans, 9.5, W - 2 * M)) {
      y = pdf.room(y);
      text(line, M, y, 9.5, sans, INK);
      y -= 13.5;
    }
    y -= 5;
  }
  return pdf.save();
}
