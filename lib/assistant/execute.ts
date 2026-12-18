import "server-only";
import { applyFilters, hiddenLockedCount, listingId, parseFilters, toQuery, type Filters, type Listing } from "@/lib/filters";
import { getEnquiries } from "@/lib/activity";
import { formatPrice, formatYieldOf, timeAgo } from "@/lib/format";
import { mandateFit } from "@/lib/recommend";
import { getStaffReview } from "@/lib/staff-review";
import { assetClassLabel, regionLabel } from "@/lib/taxonomy";
import type { User } from "@/lib/types";
import { findUserById } from "@/lib/users";
import { parseMessage, requestedCount } from "./fallback";
import type { TurnContext } from "./interpret";
import { describeFilters, describeMandate, row, statedCriteria, type AboutFacts, type Facts } from "./respond";
import { describeWhen, mergeDetails } from "./slots";
import { resultIds, type ContactDetails, type ConversationState } from "./state";
import type { ToolCall } from "./tools";
import type { AssistantResponse, RequestProposal } from "./types";

// Step 2 of a turn: carrying out the tool call with the portal's own business
// logic (the same filters, mandate check and NDA rules as the pages), and
// working out the next conversation state. Nothing is sent or saved here:
// a call or viewing request goes out only when the investor confirms it, and
// the chat window sends it.

export const MAX_COMPARE = 4;

/** What the reply step needs: either a finished reply, or facts to write one from. */
export type Draft =
  | { kind: "fixed"; reply: string }
  | { kind: "results"; action: "search" | "compare" | "answer"; facts: Facts; filters: Filters; note: string; offMarket: number }
  | { kind: "about"; facts: AboutFacts };

export type Executed = { draft: Draft; response: Partial<AssistantResponse>; state: ConversationState };

type Open = Extract<Listing, { locked: false }>;
const isOpen = (l: Listing): l is Open => !l.locked;

export async function execute(call: ToolCall, ctx: TurnContext): Promise<Executed> {
  const { state, user } = ctx;
  const fixed = (reply: string, next: Partial<ConversationState> = {}, response: Partial<AssistantResponse> = {}): Executed => ({
    draft: { kind: "fixed", reply },
    response: { stay: true, ...response },
    state: { ...state, ...next },
  });
  const advisor = advisorOf(user);

  switch (call.tool) {
    case "greet":
      return fixed(`Hello ${user.name.split(" ")[0]}. I can find, compare and explain Knight Frank's listings. Try "logistics in Europe above 6%" or "compare my saved deals".`);
    case "thanks":
      return fixed("You're welcome. Ask me anything else about the listings.");
    case "other":
      return fixed(`I can only help with Knight Frank's listings: finding deals, comparing them and answering questions about them.${advisor ? ` For anything else, ${advisor.text} is happy to help.` : ""}`, { lastAction: "other" });
    case "clarify":
      return fixed(`I can do one thing at a time. Which would you like first: ${call.options.slice(0, -1).join(", ")} or ${call.options[call.options.length - 1]}?`, { lastAction: "other" });
    case "search":
      return search(call, ctx);
    case "compare":
      return call.ids ? compareIds(call.ids, ctx) : compareSearch(call.filters ?? ctx.prev, ctx, call.adjustments);
    case "explain":
      return explain(call, ctx);
    case "save":
      return save(call.ids, ctx);
    case "unresolved":
      return fixed(unresolvedReply(call, state), {});
    case "contact":
      return contact(call, ctx);
    case "confirm": {
      const p = state.pending;
      if (!p) return fixed("There's nothing waiting for your confirmation. Ask me to find or compare deals, or to arrange a call with your advisor.", { lastAction: "confirm" });
      const proposal = proposalFor(p.details, ctx);
      if (!proposal) return fixed("I can't send requests from this account.", { pending: undefined });
      return fixed(`Sending your request to ${proposal.advisorName.split(" ")[0]} now.`, { pending: undefined, lastAction: "confirm" }, { proposal, autoSend: true });
    }
    case "cancel":
      return state.pending
        ? fixed("OK, I won't send that request. Let me know if you'd like to arrange a call later.", { pending: undefined, lastAction: "cancel" })
        : fixed("OK. Ask me anything else about the listings.", { lastAction: "cancel" });
  }
}

// ─── Search and compare ─────────────────────────────────────────────────────

function results(f: Filters, ctx: TurnContext) {
  const all = applyFilters(ctx.listings, f);
  const open = all.filter(isOpen);
  // For a name or keyword search, don't mention hidden off-market deals: "3
  // off-market deals need an NDA" after searching a name could hint it exists.
  const lockedHidden = f.q ? 0 : hiddenLockedCount(ctx.listings, f);
  const lockedInResults = f.q ? 0 : all.length - open.length;
  return { all, open, lockedHidden, lockedInResults };
}

function facts(f: Filters, r: ReturnType<typeof results>, ctx: TurnContext, rows: Open[], extra: Partial<Facts> = {}): Facts {
  const m = ctx.user.role === "investor" ? ctx.user.mandate : undefined;
  return {
    basis: null,
    filters: describeFilters(f),
    total: r.all.length,
    lockedInResults: r.lockedInResults,
    lockedHiddenByDetailFilters: r.lockedHidden,
    // Only mentioned when some results fit (a "0 fit" note on every answer is noise).
    mandateFits: m ? r.open.filter((l) => l.fits).length || null : null,
    opening: "portal results",
    note: "",
    rows: rows.map((l) => row(l.property, l.fits)),
    ...extra,
  };
}

const portalHref = (f: Filters, ctx: TurnContext) => `/portal${toQuery(f, ctx.d) ? `?${toQuery(f, ctx.d)}` : ""}`;

function search(call: Extract<ToolCall, { tool: "search" }>, ctx: TurnContext): Executed {
  const { state, d } = ctx;
  const f = withPrefs(call.filters, ctx);
  const r = results(f, ctx);
  // Nothing recognised, and the words as typed found nothing: say so honestly.
  if (call.keywordOnly && r.all.length === 0) {
    return {
      draft: {
        kind: "fixed",
        reply:
          "Sorry, I couldn't work out what you're looking for. Try naming a region, asset class, yield or price, " +
          'for example "logistics in Europe above 6%", "hotels in the Middle East under AED 500m" or "compare the top 2 offices in the UK".',
      },
      response: { stay: true },
      state: { ...state, lastAction: "other" },
    };
  }
  // Confidential deals are described by the app, never the AI: only what the
  // locked cards show (region, asset class, price guide), and how to open them.
  const reply = f.access && f.access !== "open" ? accessReply(f, r.all, ctx) : null;
  const m = ctx.user.role === "investor" ? ctx.user.mandate : undefined;
  const basis = call.byMandate && m ? describeMandate(m) : null;
  return {
    draft: reply ? { kind: "fixed", reply } : { kind: "results", action: "search", facts: facts(f, r, ctx, r.open.slice(0, 6), { basis }), filters: f, note: adjusted(call.adjustments), offMarket: r.lockedInResults + r.lockedHidden },
    response: { href: portalHref(f, ctx), count: r.all.length },
    state: {
      ...state,
      filters: toQuery(f, d),
      shownIds: resultIds(r.all),
      view: "results",
      // One open deal on screen: that is what "it" means next.
      focusId: r.open.length === 1 ? r.open[0].property.id : undefined,
      lastAction: "search",
      prefs: nextPrefs(ctx),
    },
  };
}

function accessReply(f: Filters, all: Listing[], ctx: TurnContext) {
  const staff = ctx.user.role !== "investor";
  const count = `${all.length} ${all.length === 1 ? "opportunity matches" : "opportunities match"} ${describeFilters(f)}.`;
  if (!all.length) {
    if (f.access === "signed" && !staff) return `Nothing matches ${describeFilters(f)}. You haven't signed an NDA for any deal in this search. Ask me for "off-market deals" to see the ones you can request.`;
    const hidden = f.q ? 0 : hiddenLockedCount(ctx.listings, f);
    return `Nothing matches ${describeFilters(f)}.${hidden ? " Yield, income, size, tenure and country are only released after the NDA, so off-market deals can't be filtered by them." : ""}`;
  }
  const lines = all.slice(0, 6).map((l) =>
    l.locked
      ? `- Off-market ${assetClassLabel(l.teaser.assetClass, true)} deal, ${regionLabel(l.teaser.region)}: price guide ${l.teaser.priceGuide}`
      : `- ${l.property.name}, ${l.property.city}: ${formatPrice(l.property)}, ${formatYieldOf(l.property)} yield${staff ? "" : " (NDA signed)"}`,
  );
  if (all.length > 6) lines.push(`and ${all.length - 6} more in the portal.`);
  const locked = all.some((l) => l.locked);
  return [count, lines.join("\n"), locked ? "To see a deal's name, location, yield and documents, open its card and sign the NDA." : ""].filter(Boolean).join("\n\n");
}

/** "Compare logistics in Europe": the top open results of a search. */
function compareSearch(input: Filters, ctx: TurnContext, adjustments?: string[]): Executed {
  const f = withPrefs(input, ctx);
  const r = results(f, ctx);
  const ids = r.open.slice(0, Math.min(f.limit ?? MAX_COMPARE, MAX_COMPARE)).map((l) => l.property.id);
  let note = "";
  if (ctx.user.role !== "investor") note = "Side-by-side comparison is part of the investor view, so the results are shown in the portal instead.";
  else if (f.limit === 1) note = "Comparing needs at least two deals, so the top one is shown in the portal instead.";
  else if (ids.length < 2) note = "There are fewer than two open deals to compare, so the results are shown in the portal instead.";
  else if (f.limit && f.limit > MAX_COMPARE) note = `The compare view shows up to ${MAX_COMPARE} deals at once, so these are the first ${MAX_COMPARE}.`;
  note = [adjusted(adjustments), note].filter(Boolean).join(" ");
  const comparing = ctx.user.role === "investor" && f.limit !== 1 && ids.length >= 2;
  const rows = comparing ? r.open.slice(0, ids.length) : r.open.slice(0, 6);
  const base = { ...ctx.state, filters: toQuery(f, ctx.d), shownIds: resultIds(r.all), prefs: nextPrefs(ctx) };
  return {
    draft: { kind: "results", action: comparing ? "compare" : "search", facts: facts(f, r, ctx, rows, { opening: comparing ? "compare view" : "portal results" }), filters: f, note, offMarket: r.lockedInResults + r.lockedHidden },
    response: comparing ? { href: `/compare?ids=${ids.join(",")}`, count: r.all.length } : { href: portalHref(f, ctx), count: r.all.length },
    state: comparing
      ? { ...base, comparedIds: ids, view: "compare", focusId: undefined, lastAction: "compare" }
      : { ...base, view: "results", focusId: r.open.length === 1 ? r.open[0].property.id : undefined, lastAction: "search" },
  };
}

/** "Compare the first two", "compare my saved deals": specific deals. */
function compareIds(ids: string[], ctx: TurnContext): Executed {
  const { state, user } = ctx;
  const picked = pick(ids, ctx);
  const open = picked.filter(isOpen);
  const locked = picked.length - open.length;
  const fixed = (reply: string): Executed => ({ draft: { kind: "fixed", reply }, response: { stay: true }, state });
  if (user.role !== "investor") return fixed("Side-by-side comparison is part of the investor view. The deals are in the portal.");
  if (!picked.length) return fixed("You haven't saved any deals yet. Tap the heart on a card or a property page to add it to your favourites, then ask me again.");
  if (open.length < 2) {
    const lockedText = locked ? ` The other${locked === 1 ? " is an off-market deal" : "s are off-market deals"} and need${locked === 1 ? "s" : ""} an NDA before they can be compared.` : "";
    return fixed(open.length ? `Only one of those is open to compare: ${open[0].property.name}.${lockedText}` : `Those are off-market deals: sign the NDA to see and compare them.`);
  }
  const n = Math.max(2, Math.min(requestedCount(ctx.req.message) ?? MAX_COMPARE, MAX_COMPARE));
  const chosen = open.slice(0, n);
  const note = [
    locked ? `${locked} off-market ${locked === 1 ? "deal is" : "deals are"} left out until you sign the NDA.` : "",
    open.length > MAX_COMPARE ? `The compare view shows up to ${MAX_COMPARE} deals at once.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const f = { ...ctx.prev };
  const r = { all: chosen as Listing[], open: chosen, lockedHidden: 0, lockedInResults: 0 };
  return {
    draft: { kind: "results", action: "compare", facts: { ...facts(f, r, ctx, chosen), filters: "the deals you picked", opening: "compare view" }, filters: f, note, offMarket: 0 },
    response: { href: `/compare?ids=${chosen.map((l) => l.property.id).join(",")}`, count: chosen.length },
    state: { ...state, comparedIds: chosen.map((l) => l.property.id), view: "compare", focusId: undefined, lastAction: "compare" },
  };
}

// ─── Questions about specific deals ─────────────────────────────────────────

function explain(call: Extract<ToolCall, { tool: "explain" }>, ctx: TurnContext): Executed {
  const { state, user, req, d } = ctx;
  const fixed = (reply: string, response: Partial<AssistantResponse> = {}): Executed => ({ draft: { kind: "fixed", reply }, response: { stay: true, ...response }, state: { ...state, lastAction: "explain" } });
  if (call.about === "saved" && user.role !== "investor") {
    return fixed("Favourites are part of the investor view. Each client's saved deals are on their client page in the staff area.");
  }
  const picked = pick(call.ids, ctx);
  const open = picked.filter(isOpen);
  const locked = picked.length - open.length;
  if (call.about === "saved" && !picked.length) {
    return fixed("You haven't saved any deals yet. Tap the heart on a card or a property page to add it to your favourites, then ask me again.");
  }
  if (!open.length) {
    return fixed(
      call.about === "saved"
        ? `Your saved ${locked === 1 ? "deal is" : "deals are"} confidential. Sign the NDA to see the details, and I can then compare ${locked === 1 ? "it" : "them"} for you.`
        : `${picked.length === 1 ? "That is an off-market deal" : "Those are off-market deals"}. ${call.about === "this" ? "Sign the NDA on this page" : "Sign the NDA on its page"} to see the details, and I can then answer questions about ${picked.length === 1 ? "it" : "them"}.`,
    );
  }

  // The order the question asks for ("which has the highest yield?"), using the portal's own sort.
  const asked = parseMessage(req.message, parseFilters(new URLSearchParams(""), d), d).filters.sort;
  const rank = asked !== d.sort && asked !== "match" ? asked : undefined;
  const ordered = rank ? (applyFilters(open, { ...parseFilters(new URLSearchParams(""), d), sort: rank }) as Open[]) : open;

  const m = user.role === "investor" ? user.mandate : undefined;
  const about =
    call.about === "saved"
      ? "the investor's favourites (deals they saved)"
      : call.about === "this"
        ? "the property the investor is looking at"
        : "the deals the investor is asking about, from their current results";
  const factsAbout: AboutFacts = {
    about,
    mandate: m ? describeMandate(m) : null,
    confidentialNotShown: locked,
    rank,
    rows: ordered.slice(0, 6).map((l) => ({
      ...row(l.property, l.fits, true),
      id: l.property.id,
      highlights: l.property.highlights.slice(0, 4),
      mandateCheck: m ? statedCriteria(mandateFit(l.property, m), m) : null,
    })),
  };
  return {
    draft: { kind: "about", facts: factsAbout },
    response: { stay: true, ...(call.about === "saved" ? { href: "/favourites" } : {}), count: open.length },
    // The deal a one-deal answer (or the top of a ranking) is about becomes "it".
    state: { ...state, focusId: ordered.length === 1 || rank ? ordered[0].property.id : state.focusId, lastAction: "explain" },
  };
}

/** P1: the deal is identified and checked; saving from the chat itself comes in P3. */
function save(ids: string[], ctx: TurnContext): Executed {
  const picked = pick(ids, ctx);
  const target = picked[0];
  const state = { ...ctx.state, lastAction: "save" as const };
  if (ctx.user.role !== "investor") return { draft: { kind: "fixed", reply: "Favourites are part of the investor view." }, response: { stay: true }, state };
  if (!target) return { draft: { kind: "fixed", reply: "Which deal would you like to save? Name it, or say for example \"the first one\"." }, response: { stay: true }, state };
  if (target.locked) {
    return { draft: { kind: "fixed", reply: "That one is an off-market deal. Sign the NDA on its page to see the details; you can save it there." }, response: { stay: true }, state };
  }
  const p = target.property;
  return {
    draft: { kind: "fixed", reply: `${p.name} is the one you mean. I can't save deals from the chat yet: open it and tap the heart to add it to your favourites.` },
    response: { stay: true, href: `/property/${p.id}` },
    state: { ...state, focusId: p.id },
  };
}

function unresolvedReply(call: Extract<ToolCall, { tool: "unresolved" }>, s: ConversationState) {
  const where = s.view === "compare" ? "comparison" : "results";
  if (call.problem === "no-list") return "I'm not sure which deals you mean: there are no results yet. Try a search first, for example \"logistics in Europe above 6%\".";
  if (call.problem === "no-focus") return "Which deal do you mean? Name it, or point to it in your results, for example \"the first one\".";
  return call.listSize === 1 ? `There's only one deal in your current ${where}.` : `There are only ${call.listSize} deals in your current ${where}.`;
}

// ─── Calls and meetings ─────────────────────────────────────────────────────

function advisorOf(user: User) {
  const a = user.role === "investor" && user.advisorId ? findUserById(user.advisorId) : null;
  return a ? { name: a.name, first: a.name.split(" ")[0], text: `${a.name}, ${a.title}${a.phone ? ` (${a.phone})` : ""}` } : null;
}

function proposalFor(details: ContactDetails, ctx: TurnContext): RequestProposal | null {
  const a = advisorOf(ctx.user);
  if (!a) return null;
  const l = details.propertyId ? ctx.listings.find((x) => listingId(x) === details.propertyId) : undefined;
  return {
    topic: details.topic === "viewing" && l ? "viewing" : "call",
    when: describeWhen(details),
    propertyId: l ? listingId(l) : undefined,
    propertyName: l ? (l.locked ? "Off-market opportunity" : l.property.name) : undefined,
    advisorName: a.name,
  };
}

const PROPOSE = "check the details below and press Send";

async function contact(call: Extract<ToolCall, { tool: "contact" }>, ctx: TurnContext): Promise<Executed> {
  const { state, user } = ctx;
  const a = advisorOf(user);
  const done = (reply: string, next: Partial<ConversationState>, proposal?: RequestProposal): Executed => ({
    draft: { kind: "fixed", reply },
    response: { stay: true, ...(proposal ? { proposal } : {}) },
    state: { ...state, lastAction: "contact", ...next },
  });
  if (!a) return done("I can't book calls or meetings. Client contact details and enquiries are in the staff area.", {});

  // Build on the request already being put together, or start one.
  const base: ContactDetails = state.pending?.details ?? { topic: "call" };
  const fresh = Object.fromEntries(Object.entries(call.details).filter(([, v]) => v !== undefined)) as Partial<ContactDetails>;
  const details = mergeDetails(call.update ? base : { ...base, topic: fresh.topic ?? base.topic, propertyId: fresh.propertyId ?? base.propertyId }, fresh);
  const proposal = proposalFor(details, ctx)!;
  const pending = { kind: "contact" as const, details };
  const focus = details.propertyId ?? state.focusId;

  if (call.question === "status") {
    const review = await getStaffReview();
    const sent = (await getEnquiries(user.id)).find((e) => !e.sample && e.via === "assistant");
    if (sent) {
      const status = review.handled[sent.ref]
        ? `${a.first} has picked it up and will confirm the time with you directly.`
        : `${a.first} hasn't picked it up yet and will confirm the time with you directly.`;
      return done(`Your request${sent.when ? ` for ${sent.when}` : ""} (ref ${sent.ref}) reached ${a.first} ${timeAgo(sent.at)}. ${status} Nothing is booked until ${a.first} confirms.`, {});
    }
    return done(`No, nothing has been booked or requested yet. I can send ${a.first} a request for you: ${PROPOSE}.`, { pending, focusId: focus }, proposal);
  }
  if (call.question === "who") {
    return done(`Your advisor is ${a.text}. If you'd like a call, I can send ${a.first} a request: ${PROPOSE}.`, { pending, focusId: focus }, proposal);
  }
  if (call.update) {
    const when = describeWhen(details);
    return done(`Got it: ${when}. Say "yes" or ${PROPOSE}; ${a.first} gets the request straight away and will confirm the time with you.`, { pending, focusId: focus }, proposal);
  }
  const what = proposal.topic === "viewing" ? `a viewing of ${proposal.propertyName}` : `a call${proposal.propertyName ? ` about ${proposal.propertyName}` : ""}`;
  const when = describeWhen(details);
  return done(
    `I can send ${a.text} a request for ${what}${when ? ` ${when}` : ""}. I can't book it myself; ${a.first} confirms the time with you. ${when ? `Say "yes" or ${PROPOSE}.` : `When would suit you? Or ${PROPOSE}.`}`,
    { pending, focusId: focus },
    proposal,
  );
}

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Listings for these ids that this user may see (an off-market deal stays a teaser), in the given order. */
function pick(ids: string[], ctx: TurnContext): Listing[] {
  const byId = new Map(ctx.listings.map((l) => [listingId(l), l]));
  return [...new Set(ids)].flatMap((id) => byId.get(id) ?? []);
}

/** Preferences said in this message carry to the next new search ("in euros", "cheapest first"). */
function nextPrefs(ctx: TurnContext): ConversationState["prefs"] {
  const own = parseMessage(ctx.req.message, parseFilters(new URLSearchParams(""), ctx.d), ctx.d).filters;
  return {
    ...ctx.state.prefs,
    ...(own.ccy !== ctx.d.ccy ? { ccy: own.ccy } : {}),
    ...(own.sort !== ctx.d.sort ? { sort: own.sort } : {}),
  };
}

/** Applies earlier preferences to a search that doesn't set its own. */
function withPrefs(f: Filters, ctx: TurnContext): Filters {
  const { prefs } = ctx.state;
  const own = parseMessage(ctx.req.message, parseFilters(new URLSearchParams(""), ctx.d), ctx.d).filters;
  return {
    ...f,
    // The currency is never swapped here: amounts are typed in f.ccy, and a
    // change of currency is converted where the filters are built (operations.ts).
    ccy: f.ccy,
    sort: own.sort === ctx.d.sort && f.sort === ctx.d.sort && prefs.sort ? prefs.sort : f.sort,
  };
}

/** What the app changed on its own while applying the request, said plainly. */
function adjusted(a?: string[]) {
  return a?.length ? `I ${a.join(" and ")}.` : "";
}
