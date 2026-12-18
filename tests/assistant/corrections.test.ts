import { afterAll, describe, expect, it, vi } from "vitest";
import fx from "@/data/fx.json";
import kf from "@/data/kf-properties.json";
import samples from "@/data/sample-properties.json";
import { withoutLocked } from "@/lib/assistant/history";
import { relativeChange, wordsToDigits } from "@/lib/assistant/numbers";
import { countriesIn, countryName } from "@/lib/assistant/places";
import { UNDERSTAND } from "@/lib/assistant/prompt";
import { parseFilters } from "@/lib/filters";
import { filterDefaultsFor, toListings } from "@/lib/listings";
import { getProperties } from "@/lib/properties";
import { findUserById } from "@/lib/users";
import { chat, EU, eu } from "./drive";
import { sdk, systemText } from "./fake-sdk";
import { attempts } from "./no-network";

// Tests written with the corrections that followed the assistant audit
// (2026-12-18). Like the audit set: the real pipeline and the real AI client on
// a scripted SDK, network blocked. Expected results are worked out here from
// the data files, not with the app's own filters.

vi.unmock("@/lib/assistant/llm");
vi.mock("@anthropic-ai/sdk", () => import("./fake-sdk"));

type Raw = { id: string; name: string; country: string; region: string; assetClass: string; currency: string; price: number | null; yield: number | null; tenure: string; confidential: boolean; status: string };
const DATA = [...kf, ...samples] as unknown as Raw[];
const rates = fx.rates as Record<string, number>;
const inCcy = (p: Raw, ccy: string) => (p.price == null ? null : (p.price * rates[p.currency]) / rates[ccy]);
const open = DATA.filter((p) => !p.confidential && p.status !== "archived");
const pick = (test: (p: Raw) => boolean) => open.filter(test);
const ids = (l: { id: string }[]) => l.map((p) => p.id).sort();
const byYield = (l: Raw[]) => [...l].sort((a, b) => (b.yield ?? -1) - (a.yield ?? -1));
const LOCKED = DATA.filter((p) => p.confidential);

const call = { tool: "contact", topic: "call" };
const why = { ...eu, detail: "analysis" };
const eur = (over: object) => ({ tool: "search", mode: "new", set: { ...EU, ...over } });

describe("the four Knight Frank example questions (expected results from the data files)", () => {
  const QUESTIONS: { say: string; ai: object; expected: string[]; compare?: boolean }[] = [
    {
      say: "Show me all logistics assets in Europe yielding above 6.5%",
      ai: eur({ minYield: 6.5 }),
      expected: ids(pick((p) => p.region === "europe" && p.assetClass === "industrial" && (p.yield ?? 0) >= 6.5)),
    },
    {
      say: "What hotels are available in the Middle East below AED 500 million?",
      ai: { tool: "search", mode: "new", set: { regions: ["middle-east"], assets: ["hotels"], maxPrice: 500, currency: "AED" } },
      expected: ids(pick((p) => p.region === "middle-east" && p.assetClass === "hotels" && (inCcy(p, "AED") ?? Infinity) <= 500e6)),
    },
    {
      say: "Compare the three highest-yielding office assets in the UK",
      ai: { tool: "compare", mode: "new", set: { regions: ["uk"], assets: ["offices"], sort: "yield-desc", limit: 3 } },
      expected: ids(byYield(pick((p) => p.region === "uk" && p.assetClass === "offices")).slice(0, 3)),
      compare: true,
    },
    {
      say: "Show me income-producing logistics investments in Europe between €50m and €150m, above 6%, excluding leasehold",
      ai: eur({ minPrice: 50, maxPrice: 150, currency: "EUR", minYield: 6, tenure: "freehold" }),
      expected: ids(
        pick((p) => {
          const price = inCcy(p, "EUR");
          return p.region === "europe" && p.assetClass === "industrial" && price != null && price >= 50e6 && price <= 150e6 && (p.yield ?? 0) >= 6 && p.tenure !== "leasehold";
        }),
      ),
    },
  ];
  for (const [i, x] of QUESTIONS.entries())
    for (const off of [false, true])
      it(`Q${i + 1} ${off ? "built-in rules" : "AI (mocked)"}: ${x.say}`, async () => {
        expect(x.expected.length).toBeGreaterThan(0);
        const [r] = await chat({ say: [x.say], ai: [x.ai], off });
        if (x.compare) expect((new URLSearchParams(r.href!.split("?")[1]).get("ids") ?? "").split(",").sort()).toEqual(x.expected);
        else {
          expect([...r.state!.shownIds].sort()).toEqual(x.expected);
          expect(r.count).toBe(x.expected.length);
          expect(r.reply).toContain(`${x.expected.length} ${x.expected.length === 1 ? "opportunity matches" : "opportunities match"}`);
        }
        // Every deal named in the reply is one of the expected ones, and the answer cost one AI call at most.
        for (const p of DATA) if (r.reply.includes(p.name)) expect(x.expected).toContain(p.id);
        expect(r.calls).toBe(off ? 0 : 1);
      });
});

describe("grounding: AI text is shown only when every claim checks out", () => {
  const ask = async (reply: string) => (await chat({ say: ["why these logistics deals in Europe?"], ai: [why], reply }))[0];
  const REJECT: [string, string][] = [
    ["a wrong yield", "Coslada Urban Logistics Portfolio yields 9.90%."],
    ["a wrong price", "Rhine Gateway Logistics Park is priced at €74m."],
    ["another deal's yield", "Rhine Gateway Logistics Park yields 7.10%."],
    ["the wrong currency", "Coslada Urban Logistics Portfolio is priced at £74m."],
    ["a wrong tenure", "Coslada Urban Logistics Portfolio is freehold."],
    ["a wrong city", "Rhine Gateway Logistics Park is in Madrid."],
    ["a wrong lease term", "Rhine Gateway Logistics Park has a WAULT of 12 years."],
    ["an invented property", "Porto Harbour Depot is the standout."],
    ["an invented tenant", "Rhine Gateway Logistics Park is let to Amazon."],
    ["a wrong ranking", "Saint-Priest Distribution Centre has the highest yield."],
    ["a wrong comparison", "Saint-Priest Distribution Centre has a higher yield than Coslada Urban Logistics Portfolio."],
    ["an unpublished quality", "Coslada Urban Logistics Portfolio is risk-free with a guaranteed income."],
    ["an availability claim", "Coslada Urban Logistics Portfolio is under offer."],
    ["a claim that something was done", "I have booked your viewing."],
    ["a false 'not stated'", "Rhine Gateway Logistics Park has no stated WAULT."],
    ["a hidden deal", "There is also an off-market scheme in Frankfurt."],
    ["a wrong count", "There are nine deals here."],
  ];
  for (const [what, text] of REJECT)
    it(`rejects ${what}`, async () => {
      const r = await ask(text);
      expect(r.calls).toBe(2); // the AI was asked, so the check is what stopped it
      expect(r.source).toBe("app");
      expect(r.reply).not.toContain(text);
      expect(r.reply).toMatch(/6 opportunities match/);
    });
  const ACCEPT = [
    "Coslada Urban Logistics Portfolio has the highest yield at 7.10%, but it is leasehold.",
    "Rhine Gateway Logistics Park in Duisburg is freehold, priced at €92m and yields 6.80%.",
    "Rhine Gateway Logistics Park has a WAULT of 8.5 years, longer than Coslada Urban Logistics Portfolio.",
    "- Coslada Urban Logistics Portfolio: 7.10% yield, €74m\n- Rhine Gateway Logistics Park: 6.80% yield, €92m",
    "Coslada Urban Logistics Portfolio is leasehold, which is a point to weigh.",
  ];
  for (const text of ACCEPT)
    it(`accepts: ${text.slice(0, 60)}`, async () => {
      const r = await ask(text);
      expect(r.reply).toContain(text);
      expect(r.source).toBe("ai");
    });
});

describe("conversation state", () => {
  it("a 'yes' after an unrelated search does not send the old request; it is asked again", async () => {
    const r = await chat({ say: ["arrange a call", "logistics in Europe", "yes", "yes"], ai: [call, eu] });
    expect(r[2].autoSend).toBeUndefined();
    expect(r[2].proposal).toBeDefined();
    expect(r[3].autoSend).toBe(true);
  });
  for (const word of ["perfect", "great", "thanks", "ok", "lovely, thank you"])
    it(`"${word}" never sends a request`, async () => {
      const r = await chat({ say: ["arrange a call", word], ai: [call] });
      expect(r[1].autoSend).toBeUndefined();
      expect(r[1].reply).toMatch(/Nothing has been sent/);
      expect(r[1].calls).toBe(0);
    });
  it("a second 'yes' has nothing left to send", async () => {
    const r = await chat({ say: ["arrange a call", "yes", "yes"], ai: [call] });
    expect(r[1].autoSend).toBe(true);
    expect(r[2].autoSend).toBeUndefined();
    expect(r[2].reply).toMatch(/nothing waiting/);
  });
  it("'no' then 'yes' sends nothing", async () => {
    const r = await chat({ say: ["arrange a call", "no", "yes"], ai: [call] });
    expect(r[2].autoSend).toBeUndefined();
  });
  it("an option is picked by name or number from the question that offered it", async () => {
    const hotels = { tool: "search", mode: "new", set: { q: "Dubai", assets: ["hotels"] } };
    const r = await chat({ say: ["hotels in Dubai or offices in London", "the first one"], ai: [{ tool: "clarify", options: ["hotels in Dubai", "offices in London"] }, hotels] });
    expect(r[1].q.asset).toBe("hotels");
    expect(r[1].count).toBe(pick((p) => p.assetClass === "hotels" && (p as unknown as { city: string }).city === "Dubai").length);
  });
  it("'go back to my previous search' restores it exactly, without AI", async () => {
    const r = await chat({ say: ["logistics in Europe above 6%", "hotels in the Middle East", "Go back to my previous search"], ai: [eur({ minYield: 6 }), { tool: "search", mode: "new", set: { regions: ["middle-east"], assets: ["hotels"] } }] });
    expect(r[2].q).toEqual(r[0].q);
    expect(r[2].calls).toBe(0);
  });
  it("with no earlier search, 'go back' says so", async () => {
    const r = await chat({ say: ["logistics in Europe", "go back"], ai: [eu] });
    expect(r[1].reply).toMatch(/no earlier one/);
  });
});

describe("geography and amounts", () => {
  const regionsOf = (r: { q: Record<string, string> }) => (r.q.region ?? "").split(",").filter(Boolean);
  for (const off of [false, true]) {
    const mode = off ? "built-in rules" : "AI (mocked)";
    for (const say of ["Not in Europe", "Anywhere except Europe"])
      it(`"${say}" leaves Europe out and invents no region (${mode})`, async () => {
        const r = (await chat({ off, say: ["logistics in Europe", say], ai: [eu, { tool: "search", excludeRegions: ["europe"] }] }))[1];
        expect(regionsOf(r)).toHaveLength(7);
        expect(regionsOf(r)).not.toContain("europe");
        expect(r.q.asset).toBe("industrial");
        const shown = r.state!.shownIds.map((id) => DATA.find((p) => p.id === id)!);
        expect(shown.length).toBe(r.count);
        expect(shown.every((p) => p.region !== "europe" && p.assetClass === "industrial")).toBe(true);
      });
    it(`"It need not be just Europe" drops only the geography (${mode})`, async () => {
      const r = (await chat({ off, say: ["logistics in Europe above 6%", "It need not be just Europe"], ai: [eur({ minYield: 6 }), { tool: "search", anywhere: true }] }))[1];
      expect(r.q).toMatchObject({ asset: "industrial", minYield: "6" });
      expect(r.q.region).toBeUndefined();
    });
    it(`"What about Dubai?" keeps the rest of the search (${mode})`, async () => {
      const r = (await chat({ off, say: ["hotels in Europe", "What about Dubai?"], ai: [{ tool: "search", mode: "new", set: { regions: ["europe"], assets: ["hotels"] } }, { tool: "search", set: { q: "Dubai" } }] }))[1];
      expect([...r.state!.shownIds].sort()).toEqual(ids(pick((p) => p.assetClass === "hotels" && (p as unknown as { city: string }).city === "Dubai")));
    });
    it(`"Raise my budget by 20%" (${mode})`, async () => {
      const r = (await chat({ off, say: ["logistics in Europe under €100m", "Raise my budget by 20%"], ai: [eur({ maxPrice: 100 }), { tool: "search", set: { maxPrice: 125 } }] }))[1];
      expect(r.q.maxPrice).toBe("120"); // worked out by the app, whatever the AI says
    });
    it(`"properties below 100 million dollars" (${mode})`, async () => {
      const [r] = await chat({ off, say: ["show me properties below 100 million dollars"], ai: [{ tool: "search", mode: "new", set: { maxPrice: 100, currency: "USD" } }] });
      expect(r.q).toMatchObject({ ccy: "USD", maxPrice: "100" });
      const expected = ids(pick((p) => (inCcy(p, "USD") ?? Infinity) <= 100e6));
// The count adds locked deals only where their published price guide can be under the limit.
      expect(r.state!.shownIds.filter((id) => open.some((p) => p.id === id)).every((id) => expected.includes(id))).toBe(true);
      const lockedShown = r.count! - expected.length;
      expect(lockedShown).toBeGreaterThanOrEqual(0);
      expect(lockedShown).toBeLessThanOrEqual(LOCKED.length);
      expect(r.reply).toMatch(/\$100m/);
    });
    it(`a country with nothing listed gives zero, says why, and isn't widened (${mode})`, async () => {
      const [r] = await chat({ off, say: ["hotels in Norway"], ai: [{ tool: "search", mode: "new", set: { countries: ["Norway"], assets: ["hotels"] } }] });
      expect(r.count).toBe(0);
      expect(r.reply).toMatch(/no openly listed opportunities/);
      expect(r.reply).toMatch(/haven't widened/);
    });
  }
  it("a country hiding an off-market deal answers word for word like one with none", async () => {
    const say = async (c: string) => (await chat({ say: [`logistics in ${c}`], ai: [{ tool: "search", mode: "new", set: { countries: [c], assets: ["industrial"] } }] }))[0];
    const [poland, norway] = [await say("Poland"), await say("Norway")];
    expect(poland.reply).toBe(norway.reply);
    expect(poland.count).toBe(norway.count);
  });
  it.each([
    ["a hundred million", "100 million"],
    ["half a billion", "0.5 billion"],
    ["two hundred and fifty million", "250 million"],
    ["one point five billion", "1.5 billion"],
    ["six per cent", "6 per cent"],
  ])("number words: %s", (words, digits) => expect(wordsToDigits(words)).toBe(digits));
  it("relative changes are worked out from the current bound only", () => {
    const d = filterDefaultsFor(findUserById("u1")!);
    const f = parseFilters(new URLSearchParams("maxPrice=100&minYield=6"), d);
    expect(relativeChange("raise my budget by 20%", f)).toEqual({ key: "maxPrice", value: 120 });
    expect(relativeChange("lower the yield by 0.5%", f)).toEqual({ key: "minYield", value: 5.5 });
    expect(relativeChange("double my minimum price", f)?.value).toBeUndefined();
  });
  it("every country in the data is recognised by its own name", () => {
    for (const c of new Set(DATA.map((p) => p.country))) expect(countryName(c)).toBe(c);
    expect(countriesIn("anywhere but germany")).toMatchObject({ excluded: ["Germany"] });
  });
});

describe("confidentiality", () => {
  const SECRETS = LOCKED.flatMap((p) => [p.name, p.id]);
  const clean = (r: object) => {
    const text = JSON.stringify({ ...r, state: undefined });
    for (const s of SECRETS.filter((x) => !x.startsWith("off-market"))) expect(text).not.toContain(s);
  };
  it("no reply or AI request carries a locked deal's name or figures, in searches, rankings, comparisons or recommendations", async () => {
    const r = await chat({ say: ["logistics in Europe", "which has the highest yield?", "compare them all", "what suits my mandate?", "off-market deals"], ai: [eu, { tool: "explain" }, { tool: "compare", targets: [1, 2, 3, 4, 5, 6] }, { tool: "mandate", detail: "analysis" }, { tool: "search", mode: "new", set: { access: "nda" } }] });
    r.forEach(clean);
    clean(sdk.calls);
    expect(sdk.calls.length).toBeGreaterThan(5);
  });
  it("an answer cached while the NDA was in place is not reused after it ends", async () => {
    const id = LOCKED.find((p) => p.region === "europe")!.id;
    const name = LOCKED.find((p) => p.id === id)!.name;
    const signed = { tool: "search", mode: "new", set: { access: "signed" } };
    const [before] = await chat({ ndas: [id], say: ["deals I have unlocked"], ai: [signed] });
    expect(before.reply).toContain(name);
    const [after] = await chat({ keep: true, say: ["deals I have unlocked"], ai: [signed] });
    expect(after.reply).not.toContain(name);
    expect(after.count).toBe(0);
  });
  it("earlier answers naming a deal that is locked again are taken out of the history", async () => {
    const all = await getProperties();
    const p = all.find((x) => x.confidential)!;
    const listings = toListings(all, findUserById("u1")!, {});
    const h = withoutLocked([{ role: "assistant", text: `${p.name} yields 5%` }, { role: "user", text: "thanks" }], listings, all);
    expect(JSON.stringify(h)).not.toContain(p.name);
    expect(h[1].text).toBe("thanks");
    const opened = toListings(all, findUserById("u1")!, { [p.id]: "2026-12-01T00:00:00Z" });
    expect(withoutLocked([{ role: "assistant", text: p.name }], opened, all)[0].text).toBe(p.name);
  });
  it.each([false, true])("never signs an NDA (rules only: %s)", async (off) => {
    const [r] = await chat({ off, say: ["sign the NDA for me"], ai: [{ tool: "nda" }] });
    expect(r.reply).toMatch(/Only you can sign/);
    expect(r.autoSend).toBeUndefined();
  });
});

describe("several requests in one message", () => {
  it("compare and call: both, and the call still needs a yes", async () => {
    const r = await chat({ say: ["logistics in Europe", "compare the first two and arrange a call with my advisor", "yes"], ai: [eu, { tool: "compare", targets: [1, 2], also: ["arrange a call with my advisor"] }] });
    expect(r[1].href).toMatch(/^\/compare/);
    expect(r[1].proposal).toBeDefined();
    expect(r[1].autoSend).toBeUndefined();
    expect(r[2].autoSend).toBe(true);
  });
  it("two searches: the first is done, the second is named and runs on 'next'", async () => {
    const r = await chat({ say: ["hotels in Dubai and offices in London", "next"], ai: [{ tool: "search", mode: "new", set: { q: "Dubai", assets: ["hotels"] }, also: ["offices in London"] }, { tool: "search", mode: "new", set: { q: "London", assets: ["offices"] } }] });
    expect(r[0].q.asset).toBe("hotels");
    expect(r[0].reply).toMatch(/offices in London.*haven't done/);
    expect(r[1].q.asset).toBe("offices");
  });
});

describe("actions", () => {
  it("saving needs a yes, then the window is told exactly what to save", async () => {
    const r = await chat({ say: ["logistics in Europe", "save the second one", "yes"], ai: [eu, { tool: "save", targets: [2] }] });
    expect(r[1].autoSend).toBeUndefined();
    expect(r[1].favourites).toMatchObject({ action: "save", deals: [{ id: r[0].state!.shownIds[1] }] });
    expect(r[2]).toMatchObject({ autoSend: true, send: { kind: "favourites" } });
    expect(r[2].favourites?.deals).toHaveLength(1);
    expect(r[2].reply).not.toMatch(/\b(added|saved)\b/i); // the window says so once it is done
  });
  it("removing a saved deal, and one that isn't saved", async () => {
    const id = open.find((p) => p.region === "europe" && p.assetClass === "industrial")!.id;
    const r = await chat({ saved: [id], say: ["logistics in Europe", "remove it from my favourites"], ai: [eu, { tool: "unsave", targets: [1] }] });
    const first = r[0].state!.shownIds[0];
    if (first === id) expect(r[1].favourites?.action).toBe("unsave");
    else expect(r[1].reply).toMatch(/not in your favourites/);
  });
  it("a locked deal is not saved from the chat, and not named", async () => {
    const r = await chat({ say: ["logistics in Europe", "save the last one"], ai: [eu, { tool: "save", targets: [6] }] });
    expect(r[1].favourites).toBeUndefined();
    expect(r[1].reply).toMatch(/off-market deal/);
  });
  it("a day and a time become a meeting request, never a booking", async () => {
    const r = await chat({ say: ["arrange a call", "tomorrow at 3pm Dubai time", "yes"], ai: [call] });
    expect(r[1].proposal?.meeting).toMatchObject({ time: "15:00", tz: "Asia/Dubai" });
    expect(r[1].reply).toMatch(/nothing is booked until/);
    expect(r[2].send).toEqual({ kind: "meeting" });
  });
  it("without a time it stays a callback request", async () => {
    const r = await chat({ say: ["arrange a call", "yes"], ai: [call] });
    expect(r[1].proposal?.meeting).toBeUndefined();
    expect(r[1].send).toEqual({ kind: "callback" });
  });
  it("a time that has passed is asked again, not offered", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-18T17:00:00Z"), toFake: ["Date"] });
    try {
      const r = await chat({ say: ["arrange a call", "today at 9am"], ai: [call] });
      expect(r[1].proposal).toBeUndefined();
      expect(r[1].reply).toMatch(/has passed/);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("outages, caching and cost", () => {
  it("two failures in a row pause the AI; the rules answer and say so", async () => {
    const fail = { $: "timeout" };
    const r = await chat({ say: ["logistics in Europe", "hotels in Asia", "offices in the UK"], ai: [fail, fail, eu] });
    expect(r.map((x) => x.calls)).toEqual([1, 1, 0]);
    expect(r[2].q).toMatchObject({ region: "uk", asset: "offices" });
    expect(r[2].reply).toMatch(/didn't respond/);
  });
  it("a quick server error is tried once more; a rate limit is not", async () => {
    expect((await chat({ say: ["logistics in Europe"], ai: [{ $: "500" }] }))[0].calls).toBe(2);
    expect((await chat({ say: ["logistics in Europe"], ai: [{ $: "429" }] }))[0].calls).toBe(1);
  });
  it("a changed price, another user or another mandate never gets a stored answer", async () => {
    const all = await getProperties();
    const id = open.find((p) => p.name.startsWith("Coslada"))!.id;
    const changed = all.map((p) => (p.id === id ? { ...p, price: p.price! + 5_000_000 } : p));
    const ask = (o: object) => chat({ say: ["logistics in Europe"], ai: [eu], keep: true, ...o });
    await chat({ say: ["logistics in Europe"], ai: [eu] });
    expect((await ask({}))[0].calls).toBe(0);
    expect((await ask({ deals: changed }))[0].reply).toContain("€79m");
    expect((await ask({ who: "u2" }))[0].calls).toBe(1);
    expect((await ask({ mandate: { minYield: 9 } }))[0].reply).not.toMatch(/\d+ of these fit/);
  });
  it("the instructions are identical for every user and marked for Claude's prompt cache", async () => {
    await chat({ say: ["logistics in Europe"], ai: [eu] });
    const a = sdk.calls[0].p;
    await chat({ who: "u3", say: ["hotels in Asia"], ai: [eu] });
    expect(systemText(sdk.calls[0].p)).toBe(systemText(a));
    expect(systemText(a)).toBe(UNDERSTAND);
    expect((a.system as { cache_control?: unknown }[])[0].cache_control).toEqual({ type: "ephemeral" });
  });
  it("an AI 'filters' object, old style or new, can't add a number the investor didn't give", async () => {
    for (const ai of [{ tool: "search", filters: { ...EU, maxPrice: 80 } }, eur({ maxPrice: 80, minYield: 7 })]) {
      const [r] = await chat({ say: ["logistics in Europe"], ai: [ai] });
      expect(r.q).toEqual({ region: "europe", asset: "industrial" });
    }
  });
});

afterAll(() => expect(attempts).toEqual([]));
