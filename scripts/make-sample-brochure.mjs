// Builds public/samples/sample-brochure.pdf: a FICTIONAL investment brochure
// used to demonstrate "Add property" with AI pre-fill. Run: node scripts/make-sample-brochure.mjs
import { writeFileSync } from "node:fs";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

const doc = await PDFDocument.create();
doc.setTitle("Tagus Park Logistics Centre: investment brochure (sample)");
const page = doc.addPage([595, 842]);
const serif = await doc.embedFont(StandardFonts.TimesRoman);
const sans = await doc.embedFont(StandardFonts.Helvetica);
const bold = await doc.embedFont(StandardFonts.HelveticaBold);
const ink = rgb(0.125, 0.137, 0.125);
const crimson = rgb(0.816, 0.063, 0.227);
const grey = rgb(0.42, 0.42, 0.4);

let y = 790;
const line = (text, { font = sans, size = 10, color = ink, gap = 15, x = 50 } = {}) => {
  page.drawText(text, { x, y, size, font, color });
  y -= gap;
};

line("SAMPLE BROCHURE - FICTIONAL, FOR THE KNIGHT FRANK PORTAL PROTOTYPE", { size: 8, color: crimson, gap: 34 });
line("Tagus Park Logistics Centre", { font: serif, size: 28, gap: 22 });
line("Prime freehold logistics investment north of Lisbon", { size: 12, color: grey, gap: 34 });

line("INVESTMENT SUMMARY", { font: bold, size: 9, color: crimson, gap: 16 });
for (const t of [
  "Location: Azambuja, Portugal",
  "Address: Rua da Logistica 12, 2050-306 Azambuja",
  "Type: Logistics warehouse",
  "Size: 42,500 sq m GLA",
  "Tenure: Freehold",
  "Asking price: EUR 61,500,000",
  "Net income: EUR 4,305,000 per annum",
  "Net initial yield: 6.65% (after purchaser's costs of 5.3%)",
  "WAULT: 8.4 years",
  "Occupancy: 100%",
  "Year built: 2019",
  "Tenants: Iberia Fresh Distribution, LusoParcel",
]) line(t, { gap: 16 });

y -= 14;
line("THE OPPORTUNITY", { font: bold, size: 9, color: crimson, gap: 16 });
for (const t of [
  "Tagus Park is a modern, fully let distribution centre on the A1 motorway, 45 minutes from central",
  "Lisbon and the Port of Lisbon. The building was completed in 2019 to a high specification and is let",
  "to two tenants on long leases with annual CPI-linked rent reviews.",
]) line(t, { gap: 14 });

y -= 14;
line("KEY INVESTMENT HIGHLIGHTS", { font: bold, size: 9, color: crimson, gap: 16 });
for (const t of [
  "- Fully let to two logistics operators, WAULT of 8.4 years",
  "- Annual CPI-linked rent reviews",
  "- 12.5 m clear height, 48 dock doors, BREEAM Very Good",
  "- Direct access to the A1 motorway and the Lisbon-Porto rail corridor",
  "- Freehold, with 3.2 ha of land for a future extension",
]) line(t, { gap: 15 });

y -= 20;
line("All figures are fictional and created for a technical prototype. Not an offer.", { size: 8, color: grey });

writeFileSync("public/samples/sample-brochure.pdf", await doc.save());
console.log("wrote public/samples/sample-brochure.pdf");
