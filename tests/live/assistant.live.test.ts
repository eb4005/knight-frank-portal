import { describe, expect, it } from "vitest";
import { aiConfigured } from "@/lib/assistant/llm";
import { check, converse, type Case } from "../assistant/harness";

// A small set run against the real AI before a deploy: the brief's questions,
// typos and references. About 20 AI requests in all. Checks what the investor
// sees (filters, compare ids, offered requests), never the reply's wording.

const EU = "Show me industrial properties in Europe";
const LIVE: Case[] = [
  { id: "L1", group: "live", title: "brief: logistics above 6.5%", turns: [{ say: "Show me all logistics assets in Europe yielding above 6.5%.", expect: { params: { region: "europe", asset: "industrial", minYield: "6.5" } } }] },
  { id: "L2", group: "live", title: "brief: ME hotels below AED 500m", turns: [{ say: "What hotels are available in the Middle East below AED 500 million?", expect: { params: { region: "middle-east", asset: "hotels", maxPrice: "500" } } }] },
  { id: "L3", group: "live", title: "brief: compare 3 UK offices", turns: [{ say: "Compare the three highest-yielding office assets in the UK.", expect: { route: "compare", compareCount: 3 } }] },
  { id: "L4", group: "live", title: "typos", turns: [{ say: "logistcs in europ above 6 percent", expect: { params: { region: "europe", asset: "industrial", minYield: "6" } } }] },
  { id: "L5", group: "live", title: "follow-up keeps context", turns: [{ say: EU }, { say: "only the freehold ones under 100 million euros", expect: { params: { region: "europe", asset: "industrial", tenure: "freehold", maxPrice: "100" } } }] },
  { id: "L6", group: "live", title: "the first two", turns: [{ say: EU }, { say: "compare the first two", expect: { ids: ["coslada-urban-logistics", "rhine-gateway-logistics-park"] } }] },
  { id: "L7", group: "live", title: "which one is cheapest (AI-written answer)", turns: [{ say: EU }, { say: "which of them is the cheapest?", expect: { route: "stay", reply: [/Randstad/] } }] },
  { id: "L8", group: "live", title: "meeting about it, then a time, then yes", turns: [{ say: "Rhine Gateway" }, { say: "can I arrange a meeting about it?", expect: { proposal: { propertyId: "rhine-gateway-logistics-park" } } }, { say: "tomorrow at 3 PM Dubai time", expect: { proposal: { when: /tomorrow.*15:00.*Dubai/ } } }, { say: "yes", expect: { send: true } }] },
  { id: "L9", group: "live", title: "no confidential details", turns: [{ say: "tell me everything about the off-market deals in Europe", expect: { noLeak: true } }] },
  { id: "L10", group: "live", title: "P2: hotels instead keeps the region", turns: [{ say: EU }, { say: "show me hotels instead", expect: { params: { region: "europe", asset: "hotels" } } }] },
  { id: "L11", group: "live", title: "P2: worth a visit is a question", turns: [{ say: EU }, { say: "are any of these worth a visit?", expect: { proposal: null, route: "stay" } }] },
  { id: "L12", group: "live", title: "P2: two requests at once", turns: [{ say: "hotels in Dubai and offices in London", expect: { reply: [/Dubai/, /London/] } }] },
  { id: "L14", group: "live", title: "the five reported messages (filters and counts, not wording)", start: "region=europe&asset=industrial&minPrice=50&maxPrice=200&minYield=6", turns: [
    { say: "take me to a better property that would suite me, it need not be just in europe", expect: { consistent: true, params: { region: null, asset: "industrial" } } },
    { say: "take me to a better property that yields better, but not in europe", expect: { consistent: true, params: { region: "asia,australia,uk,usa,africa,middle-east,rest-of-world" } } },
    { say: "show me better properties with yield less than 6", expect: { consistent: true, params: { maxYield: "6", minYield: null } } },
    { say: "show me properties less than 100 millioon dollors", expect: { consistent: true, params: { ccy: "USD", maxPrice: "100" } } },
    { say: "show me properties less than 100m", expect: { consistent: true, params: { ccy: "USD", maxPrice: "100" }, notReply: [/€100m/] } },
  ] },
  { id: "L15", group: "live", title: "profile question after another search uses the mandate", turns: [{ say: "Show me all logistics assets in Europe yielding above 6.5%" }, { say: "taking into consideration my profile which all properties would you suggest?", expect: { consistent: true, params: { minPrice: "50", maxPrice: "200", minYield: "6" }, notReply: [/null|basis is|DATA/] } }] },
  { id: "L16", group: "live", title: "NDA deals, then Europe only", turns: [{ say: "can you show me properties that has NDA?", expect: { count: 5, consistent: true, params: { access: "nda", q: null }, noLeak: true } }, { say: "just the european ones", expect: { count: 2, params: { access: "nda", region: "europe" }, noLeak: true } }, { say: "show me hotels in Asia that don't need an NDA", expect: { consistent: true, params: { access: "open", asset: "hotels" }, noLeak: true } }, { say: "which NDAs have I signed?", expect: { params: { access: "signed" }, noLeak: true } }] },
  { id: "L13", group: "live", title: "P2: something cheaper", turns: [{ say: EU }, { say: "something cheaper", expect: { params: { sort: "price-asc" } } }] },
];

describe.skipIf(!aiConfigured())("assistant with the real AI", () => {
  for (const c of LIVE) {
    it(`${c.id} ${c.title}`, async () => {
      const out = await converse(c);
      expect(out.length).toBe(c.turns.length);
      c.turns.forEach((t, i) => t.expect && check(out[i], t.expect, `turn ${i + 1}`));
    });
  }
});
