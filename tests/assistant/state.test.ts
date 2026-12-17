import { describe, expect, it } from "vitest";
import { runAssistant } from "@/lib/assistant/run";
import { findReference, resolveReference } from "@/lib/assistant/references";
import { describeWhen, isNo, isYes, mergeDetails, readDetails } from "@/lib/assistant/slots";
import { EMPTY_STATE, sanitizeState, type ConversationState } from "@/lib/assistant/state";
import { filterDefaultsFor, toListings } from "@/lib/listings";
import { getProperties } from "@/lib/properties";
import { findUserById } from "@/lib/users";

const sarah = findUserById("u1")!;
const d = filterDefaultsFor(sarah);
const listingsFor = async () => toListings(await getProperties(), sarah, {});

describe("conversation state is re-checked on the server", () => {
  it("drops ids that don't exist, bad zones and malformed times", async () => {
    const s = sanitizeState(
      {
        filters: "region=europe&asset=industrial&evil=1",
        shownIds: ["rhine-gateway-logistics-park", "not-a-deal", 42],
        comparedIds: ["../../etc"],
        focusId: "nope",
        lastAction: "hack",
        pending: { kind: "contact", details: { topic: "call", propertyId: "nope", tz: "Mars/Base", time: "25:99", date: "tomorrow", day: "<script>" } },
        prefs: { ccy: "XXX", sort: "drop table" },
      },
      await listingsFor(),
      d,
    );
    expect(s.filters).toBe("region=europe&asset=industrial");
    expect(s.shownIds).toEqual(["rhine-gateway-logistics-park"]);
    expect(s.comparedIds).toEqual([]);
    expect(s.focusId).toBeUndefined();
    expect(s.lastAction).toBeUndefined();
    expect(s.pending?.details).toEqual({ topic: "call" });
    expect(s.prefs).toEqual({});
  });

  it("the portal's own filters win over a stale state", async () => {
    const s = sanitizeState({ filters: "region=uk", shownIds: [] }, await listingsFor(), d, "?region=europe&asset=industrial");
    expect(s.filters).toBe("region=europe&asset=industrial");
    expect(s.shownIds.slice(0, 2)).toEqual(["coslada-urban-logistics", "rhine-gateway-logistics-park"]);
  });

  it("a window without state (open before this change) keeps its own last action", async () => {
    const res = await runAssistant(
      { message: "I said 2", current: "region=europe&asset=industrial", lastAction: "compare", history: [{ role: "user", text: "compare logistics in Europe" }] },
      sarah,
      await listingsFor(),
      d,
    );
    expect(res.href).toBe("/compare?ids=coslada-urban-logistics,rhine-gateway-logistics-park");
  });

  it("a forged state pointing at an off-market deal reveals nothing", async () => {
    const forged: Partial<ConversationState> = { ...EMPTY_STATE, shownIds: ["off-market-1001"], focusId: "off-market-1001" };
    for (const message of ["tell me about the first one", "what is its yield?", "compare it with the second one"]) {
      const res = await runAssistant({ message, current: "", history: [{ role: "user", text: "hi" }], state: forged }, sarah, await listingsFor(), d);
      expect(res.reply).not.toMatch(/Warsaw|Poland|7\.40%|€128m/);
    }
  });

  it("another user's state can't widen what this user sees", async () => {
    // James (UK offices, no NDAs) sends Sarah's ids: only the deals James may see are kept, and locked ones stay teasers.
    const james = findUserById("u2")!;
    const listings = toListings(await getProperties(), james, {});
    const s = sanitizeState({ shownIds: ["off-market-1002", "rhine-gateway-logistics-park"] }, listings, filterDefaultsFor(james));
    expect(s.shownIds).toEqual(["off-market-1002", "rhine-gateway-logistics-park"]);
    const res = await runAssistant({ message: "tell me about the first one", current: "", history: [], state: s }, james, listings, filterDefaultsFor(james));
    expect(res.reply).toMatch(/off-market/);
    expect(res.reply).not.toMatch(/Frankfurt|€310m|5\.40%/);
  });
});

describe("references", () => {
  const s: ConversationState = { ...EMPTY_STATE, shownIds: ["a", "b", "c", "d"], comparedIds: ["c", "d"], focusId: "b" };
  const ids = (message: string, state = s) => {
    const ref = findReference(message);
    return ref ? resolveReference(ref, state) : null;
  };
  it.each([
    ["compare the first two", ["a", "b"]],
    ["the last two", ["c", "d"]],
    ["save the second one", ["b"]],
    ["the first and third", ["a", "c"]],
    ["number 4", ["d"]],
    ["the last one", ["d"]],
    ["is it freehold?", ["b"]],
    ["which of these is cheapest", ["a", "b", "c", "d"]],
    ["tell me about those properties", ["a", "b", "c", "d"]],
  ])("%s", (message, expected) => expect(ids(message)?.ids).toEqual(expected));

  it("after a compare, 'both' and 'the second one' mean the compared deals", () => {
    const compared = { ...s, view: "compare" as const };
    expect(ids("tell me about both", compared)?.ids).toEqual(["c", "d"]);
    expect(ids("the second one", compared)?.ids).toEqual(["d"]);
  });
  it("out of range is reported, not guessed", () => {
    expect(ids("the fifth one")).toMatchObject({ ids: [], problem: "out-of-range", listSize: 4 });
  });
  it("'it' with nothing in focus asks which", () => {
    expect(ids("is it freehold?", { ...s, focusId: undefined })).toMatchObject({ problem: "no-focus" });
  });
  it("ordinary searches are not references", () => {
    for (const m of ["logistics in Europe above 6%", "top 3 offices", "hotels in Dubai", "last year's income"]) expect(findReference(m)).toBeNull();
  });
});

describe("call details over several messages", () => {
  const now = new Date("2026-12-18T09:00:00Z"); // a Friday
  it("reads day, part of day, time and zone", () => {
    expect(readDetails("tomorrow afternoon", now)).toMatchObject({ day: "tomorrow", date: "2026-12-19", dayPart: "afternoon" });
    expect(readDetails("At 3 PM Dubai time.", now)).toMatchObject({ time: "15:00", tz: "Asia/Dubai" });
    expect(readDetails("Monday 10:30 London", now)).toMatchObject({ day: "Monday", date: "2026-12-21", time: "10:30", tz: "Europe/London" });
    expect(readDetails("22 Dec at noon", now)).toMatchObject({ date: "2026-12-22", time: "12:00" });
    expect(readDetails("UAE time please", now)).toMatchObject({ tz: "Asia/Dubai" });
  });
  it("a zone given later re-dates a relative day in that zone", () => {
    const late = new Date("2026-12-17T23:30:00Z"); // 17 Dec in London, already 18 Dec in Dubai
    const first = mergeDetails({ topic: "call" }, readDetails("tomorrow afternoon", late), late);
    expect(first.date).toBe("2026-12-18");
    expect(mergeDetails(first, readDetails("3 PM Dubai time", late), late).date).toBe("2026-12-19");
  });
  it("a later time keeps the earlier day", () => {
    const merged = mergeDetails(mergeDetails({ topic: "call" }, readDetails("tomorrow afternoon", now)), readDetails("at 3 PM Dubai time", now));
    expect(describeWhen(merged)).toBe("tomorrow afternoon at 15:00 (Dubai time)");
  });
  it.each(["yes", "Yes.", "yes please", "go ahead", "sure, send it", "sounds good"])("yes: %s", (m) => expect(isYes(m)).toBe(true));
  it.each(["no", "no thanks", "cancel", "never mind", "not now"])("no: %s", (m) => expect(isNo(m)).toBe(true));
  it.each(["yes, but show hotels in Dubai", "no, show me offices", "noon tomorrow"])("not a bare yes/no: %s", (m) => {
    expect(isYes(m)).toBe(false);
    expect(isNo(m)).toBe(false);
  });
});
