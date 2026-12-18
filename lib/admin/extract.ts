import "server-only";
import { extractText, getDocumentProxy } from "unpdf";
import { chat } from "../assistant/llm";
import { ASSET_CLASSES } from "../taxonomy";
import { cleanDraft, CURRENCIES, type Draft, ruleExtract } from "./draft";

// Brochure → draft listing. Steps:
//  1. Read the text out of the PDF (unpdf, on the server).
//  2. Ask the AI to copy the facts it states into a fixed JSON shape.
//  3. Clean every value in code (lib/admin/draft.ts): unknown ids, out-of-range
//     numbers and anything not in the shape are dropped.
//  4. A person reviews and edits the form before anything is published.
// If the AI isn't available, plain text rules fill what they can.

/** Enough for a typical brochure's facts, and small enough for the free AI tier. */
const MAX_CHARS = 12_000;

export async function pdfText(bytes: Uint8Array) {
  const pdf = await getDocumentProxy(bytes);
  const { text, totalPages } = await extractText(pdf, { mergePages: true });
  return { text: text.slice(0, MAX_CHARS), pages: totalPages, truncated: text.length > MAX_CHARS };
}

const SYSTEM = `You extract facts from a commercial property investment brochure into JSON for a listing form.
Copy only what the document states. Never estimate, calculate or invent a value: if a fact is not stated, use null (or "" for text, [] for lists).
Return one JSON object with exactly these keys:
- name: the property's name
- address: street address if stated
- city, country: where it is (country as a full English name, e.g. "Portugal", "United Kingdom")
- assetClass: one of ${ASSET_CLASSES.map((a) => `"${a.id}" (${a.short})`).join(", ")}; data centres and warehouses are "industrial"
- subType: short type, e.g. "Logistics warehouse", "Grade A office"
- size: floor area as a number; sizeUnit: "sqm" or "sqft" as stated; sizeBasis: "GLA", "NLA", "GIA" or null
- price: asking or guide price as a full number (61500000, not 61.5); currency: ISO code, one of ${CURRENCIES.join(", ")}
- netIncome: annual net income or passing rent as a full number, same currency
- yield: the net initial yield in % as stated (6.65 for 6.65%)
- tenure: "freehold" or "leasehold"
- wault: weighted average unexpired lease term in years; occupancy: % let; yearBuilt: year
- tenants: tenant names, comma-separated
- summary: one sentence (max 200 characters) describing the opportunity, using the document's facts
- description: 2–3 sentences (max 550 characters) from the document
- highlights: up to 5 short key investment points from the document (max 140 characters each)`;

export async function extractDraft(text: string): Promise<{ draft: Draft; source: "ai" | "rules" }> {
  const reply = await chat(
    [
      { role: "system", content: SYSTEM },
      { role: "user", content: `Brochure text:\n"""\n${text}\n"""` },
    ],
    { job: "smart", json: true, maxTokens: 2000, timeoutMs: 30_000 },
  );
  if (reply) {
    try {
      const parsed = JSON.parse(reply) as Record<string, unknown>;
      return { draft: cleanDraft(parsed), source: "ai" };
    } catch {
      // not valid JSON: fall through to the rules
    }
  }
  return { draft: ruleExtract(text), source: "rules" };
}
