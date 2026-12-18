import { PDFDocument } from "pdf-lib";
import { extractText, getDocumentProxy } from "unpdf";
import { expect, it } from "vitest";
import { barsOverTime } from "@/lib/admin/overview";
import { formatIncome, formatPrice, formatYieldOf } from "@/lib/format";
import { buildImPdf } from "@/lib/im-pdf";
import { buildNdaRecordPdf } from "@/lib/nda-pdf";
import { getAllProperties } from "@/lib/properties";
import { findUserById } from "@/lib/users";

const sarah = findUserById("u1")!;
const origin = "http://localhost:1"; // photos are skipped here; the browser tests cover them

async function read(bytes: Uint8Array) {
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(bytes)), { mergePages: false });
  return text.map((t) => t.replace(/\s+/g, " "));
}
const clean = (s: string) => s.replace(/[^\x20-\x7E\xA0-\xFF€–—‘’“”•…]/g, "").replace(/\s+/g, " ");

it("every IM keeps its name, figures and disclosure, with the header and page number on each page", async () => {
  for (const p of await getAllProperties()) {
    const pages = await read(await buildImPdf(p, sarah, { origin }));
    const all = pages.join(" ");
    for (const want of [p.name, formatPrice(p), formatIncome(p), formatYieldOf(p)]) expect(all, p.id).toContain(clean(want));
    for (const h of p.highlights) expect(all, p.id).toContain(clean(h).split(" ").slice(0, 4).join(" "));
    pages.forEach((t, i) => {
      expect(t).toContain("Capital Access");
      expect(t).toContain(`Page ${i + 1} of ${pages.length}`);
      expect(t).toContain(p.isSample ? "The property and its figures are illustrative." : "Figures as published.");
    });
  }
}, 60_000);

it("a long IM continues on a second branded page", async () => {
  const p = (await getAllProperties())[0];
  const long = { ...p, description: "A longer description of the asset and its market. ".repeat(120) };
  const bytes = await buildImPdf(long, sarah, { origin });
  expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(1);
  for (const t of await read(bytes)) expect(t).toContain("Capital Access");
});

it("the NDA record says who signed, when, and whether it was confirmed", async () => {
  const p = (await getAllProperties()).find((x) => x.confidential)!;
  const signedAt = "2026-12-18T10:30:00.000Z";
  const open = (await read(await buildNdaRecordPdf(p, sarah, { signedAt }))).join(" ");
  for (const want of ["NDA signature record", p.name, sarah.name, sarah.organisation, "18 Dec 2026", "Not yet confirmed", "bound by the same obligations"]) expect(open).toContain(want);
  const confirmed = (await read(await buildNdaRecordPdf(p, sarah, { signedAt, confirmedAt: "2026-12-19T09:00:00.000Z" }))).join(" ");
  expect(confirmed).toContain("Confirmed 19 Dec 2026");
});

it("the admin chart tells days without records apart from days with none", () => {
  const now = Date.parse("2026-12-18T12:00:00Z");
  const times = ["2026-12-17T09:00:00Z", "2026-12-17T10:00:00Z"].map((t) => Date.parse(t));
  const bars = barsOverTime(times, 7, "2026-12-17T09:00:00Z", now);
  expect(bars.map((b) => b.value)).toEqual([null, null, null, null, null, 2, 0]);
  expect(barsOverTime(times, 90, "2026-12-17T09:00:00Z", now).at(-1)!.value).toBe(2);
  expect(barsOverTime([], 30, null, now).every((b) => b.value === null)).toBe(true);
});
