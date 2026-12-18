import "server-only";
import { applyFilters, hiddenLockedCount, listingId, parseFilters, toQuery, type Filters, type Listing } from "@/lib/filters";
import { getEnquiries } from "@/lib/activity";
import { formatPrice, formatYieldOf, timeAgo } from "@/lib/format";
import { getMeetings, isOpen as isOpenMeeting, outcomeLabel, type Meeting } from "@/lib/meetings";
import { mandateFit } from "@/lib/recommend";
import { getStaffReview } from "@/lib/staff-review";
import { assetClassLabel, regionLabel } from "@/lib/taxonomy";
import { ADVISOR_TZ, bothZones, zonedToUtc } from "@/lib/time";
import type { Property, User } from "@/lib/types";
import { findUserById } from "@/lib/users";
import { parseMessage, requestedCount } from "./fallback";
import type { TurnContext } from "./interpret";
import { findReference, resolveReference } from "./references";
import { describeFilters, describeMandate, rankingLine, row, statedCriteria, type AboutFacts, type Facts } from "./respond";
import { describeWhen, mergeDetails, readDetails } from "./slots";
import { resultIds, withSearch, type ContactDetails, type ConversationState } from "./state";
import type { ToolCall } from "./tools";
import type { AssistantResponse, FavouriteProposal, RequestProposal } from "./types";

// Step 2 of a turn: carrying out the tool call with the portal's own business
// logic (the same filters, mandate check and NDA rules as the pages), and
// working out the next conversation state. Nothing is sent or saved here: a
// meeting request or a change to the favourites is only offered, and the chat
// window carries it out through the portal's own actions after a "yes".

export const MAX_COMPARE = 4;

/** What the reply step needs: either a finished reply, or facts to write one from. */
export type Draft =
  | { kind: "fixed"; reply: string }
  | { kind: "results"; action: "search" | "compare"; facts: Facts; filters: Filters; note: string; offMarket: number; analysis: boolean; deals: Property[]; all: Property[] }
  | { kind: "about"; facts: AboutFacts; deals: Property[]; factsOnly: boolean };

/** `tail`: what the reply says about the other requests in the same message. */
export type Executed = { draft: Draft; response: Partial<AssistantResponse>; state: ConversationState; tail?: string };

type Open = Extract<Listing, { locked: false }>;
const isOpen = (l: Listing): l is Open => !l.locked;

export async function execute(call: ToolCall, ctx: TurnContext, rest: string[] = []): Promise<Executed> {
  let out = settle(await carryOut(call, ctx), call, ctx);
  if (rest.length) out = await others(rest, out, ctx);
  return out;
}

/**
 * A "yes" may only answer the assistant's last message. So unless this turn
 * asked for a go-ahead, whatever was waiting is kept but must be asked again.
 */
function settle(out: Executed, call: ToolCall, ctx: TurnContext): Executed {
  if (call.tool === "thanks") return out;
  const s = { ...out.state };
  const { proposal, favourites, autoSend } = out.response;
  const asking = autoSend ? null : proposal ? "contact" : favourites ? "favourites" : null;
  if (s.pending) s.pending = { kind: "contact", details: s.pending.details, ...(asking === "contact" ? { asked: true } : {}) };
  if (s.favourites) s.favourites = { action: s.favourites.action, ids: s.favourites.ids, ...(asking === "favourites" ? { asked: true } : {}) };
  if (s.question === ctx.state.question) s.question = undefined;
  return { ...out, state: s };
}

type Fixed = (reply: string, next?: Partial<ConversationState>, response?: Partial<AssistantResponse>) => Executed;
const fixedFor =
  (ctx: TurnContext): Fixed =>
  (reply, next = {}, response = {}) => ({ draft: { kind: "fixed", reply }, response: { stay: true, ...response }, state: { ...ctx.state, ...next } });

async function carryOut(call: ToolCall, ctx: TurnContext): Promise<Executed> {
  const { state, user } = ctx;
  const fixed = fixedFor(ctx);
  const advisor = advisorOf(user);

  switch (call.tool) {
    case "greet":
      return fixed(`Hello ${user.name.split(" ")[0]}. I can find, compare and explain Knight Frank's listings. Try "logistics in Europe above 6%" or "compare my saved deals".`);
    case "thanks":
      if (state.pending?.asked || state.favourites?.asked) {
        return fixed(`Nothing has been ${state.favourites?.asked ? "changed" : "sent"} yet. Say "yes" to go ahead, or "no" to drop it.`);
      }
      return fixed("You're welcome. Ask me anything else about the listings.");
    case "other":
      return fixed(`I can only help with Knight Frank's listings: finding deals, comparing them and answering questions about them.${advisor ? ` For anything else, ${advisor.text} is happy to help.` : ""}`, { lastAction: "other" });
    case "clarify":
      return fixed(`I can do one thing at a time. Which would you like first: ${call.options.slice(0, -1).join(", ")} or ${call.options[call.options.length - 1]}?`, { lastAction: "other", question: { options: call.options, about: ctx.req.message.slice(0, 200) } });
    case "search":
      return search(call, ctx);
    case "compare":
      return call.ids ? compareIds(call.ids, ctx, call.analysis) : compareSearch(call.filters ?? ctx.prev, ctx, call.adjustments, call.analysis);
    case "explain":
      return explain(call, ctx);
    case "save":
    case "unsave":
      return favourites(call.tool, call.ids, ctx);
    case "nda": {
      const locked = call.id ? ctx.listings.find((l) => l.locked && l.teaser.id === call.id) : undefined;
      if (user.role !== "investor") return fixed("NDAs are signed by investors. The staff area shows which ones are in place.");
      return fixed(
        `Only you can sign an NDA, so I can't do it for you. ${locked ? "Open the deal's page to read and sign it" : 'Ask me for "off-market deals", open the one you want and sign it there'}; its details unlock straight away.`,
        {},
        locked ? { href: `/property/${call.id}` } : {},
      );
    }
    case "unresolved":
      return fixed(unresolvedReply(call, state));
    case "contact":
      return contact(call, ctx);
    case "confirm":
      return confirm(ctx);
    case "cancel":
      if (!state.pending && !state.favourites) return fixed("OK. Ask me anything else about the listings.", { lastAction: "cancel" });
      return fixed(state.pending ? "OK, I won't send that request. Let me know if you'd like to arrange a call later." : "OK, your favourites stay as they are.", { pending: undefined, favourites: undefined, lastAction: "cancel" });
  }
}

/** "Yes": carries out what the assistant has just asked about, or asks again if the conversation has moved on. */
function confirm(ctx: TurnContext): Executed {
  const { pending, favourites: change } = ctx.state;
  const fixed = fixedFor(ctx);
  if (change && (change.asked || !pending)) {
    const offer = favouriteOffer(change.action, change.ids, ctx);
    if (!offer.deals.length) return fixed("Those favourites have already changed, so there is nothing to do.", { favourites: undefined });
    if (!change.asked) return fixed(`Just to check: shall I ${phrase(offer)}? Say "yes" or "no".`, {}, { favourites: offer });
    return fixed("Updating your favourites now.", { favourites: undefined, lastAction: "confirm" }, { favourites: offer, autoSend: true, send: { kind: "favourites" } });
  }
  if (!pending) return fixed("There's nothing waiting for your confirmation. Ask me to find or compare deals, or to arrange a call with your advisor.", { lastAction: "confirm" });
  const slot = slotOf(pending.details);
  if (slot === "past") return askAnotherTime(ctx, pending.details);
  const proposal = proposalFor(pending.details, ctx);
  if (!proposal) return fixed("I can't send requests from this account.", { pending: undefined });
  const first = proposal.advisorName.split(" ")[0];
  if (!pending.asked) {
    return fixed(`Just to check before I send anything: shall I send ${first} your request for ${whatFor(proposal)}${whenText(proposal)}? Say "yes" or "no".`, {}, { proposal });
  }
  return fixed(`Sending your request to ${first} now.`, { pending: undefined, lastAction: "confirm" }, { proposal, autoSend: true, send: { kind: proposal.meeting ? "meeting" : "callback" } });
}

/**
 * The other requests in the same message. A call or a change to the favourites
 * is offered (it still needs a "yes"); anything else is named and done next, so
 * nothing is dropped silently.
 */
async function others(rest: string[], out: Executed, ctx: TurnContext): Promise<Executed> {
  const tail: string[] = [];
  const later: string[] = [];
  for (const text of rest) {
    const offered = out.response.proposal || out.response.favourites;
    const next: TurnContext = { ...ctx, req: { ...ctx.req, message: text }, state: out.state };
    const t = text.toLowerCase();
    const wantsCall = /\b(call|meeting|viewing|appointment|visit|advis[oe]r|speak|talk)\b/.test(t);
    const wantsSave = /\b(save|bookmark|favou?rites?|shortlist)\b/.test(t);
    if (offered || !(wantsCall || wantsSave)) {
      later.push(text);
      continue;
    }
    const ref = findReference(text, ctx.listings.filter((l) => out.state.shownIds.includes(listingId(l))));
    const r = ref ? resolveReference(ref, out.state) : null;
    const ids = r && !r.problem ? r.ids : [];
    let step: Executed;
    if (wantsCall) {
      const deal = ids.length === 1 ? ids[0] : undefined;
      step = await contact({ tool: "contact", details: { ...readDetails(text), topic: /\b(viewing|visit)\b/.test(t) && deal ? "viewing" : "call", propertyId: deal } }, next);
    } else if (ids.length) {
      step = favourites(/\b(remove|unsave|delete)\b/.test(t) ? "unsave" : "save", ids, next);
    } else {
      tail.push('You also asked me to save a deal to your favourites. Tell me which one, for example "save the first one".');
      continue;
    }
    if (step.draft.kind === "fixed") tail.push(step.draft.reply);
    out = settle({ ...out, response: { ...out.response, proposal: step.response.proposal, favourites: step.response.favourites }, state: { ...step.state, lastAction: out.state.lastAction, focusId: out.state.focusId } }, { tool: "contact", details: {} }, ctx);
  }
  if (later.length) {
    const names = later.map((x) => `“${x}”`).join(" and ");
    tail.push(`You also asked for ${names}, which I haven't done yet. ${later.length > 1 ? "Which shall I do next?" : 'Say "next" and I\'ll do that.'}`);
    out = { ...out, state: { ...out.state, question: { options: later, about: "" } } };
  }
  return { ...out, tail: tail.join("\n\n") };
}

// ─── Search and compare ─────────────────────────────────────────────────────

function results(f: Filters, ctx: TurnContext) {
  const all = applyFilters(ctx.listings, f);
  const open = all.filter(isOpen);
  // For a name or keyword search, don't mention hidden off-market deals: "3
  // off-market deals need an NDA" after searching a name could hint it exists.
  const lockedHidden = f.q ? 0 : hiddenLockedCount(ctx.listings, f);
  const lockedInResults = f.q ? 0 : all.length - open.length;
  return { all, open, offMarket: lockedHidden + lockedInResults };
}

const propertiesOf = (l: Open[]) => l.map((x) => x.property);

function facts(f: Filters, total: number, open: Open[], rows: Open[], ctx: TurnContext, extra: Partial<Facts> = {}): Facts {
  const m = ctx.user.role === "investor" ? ctx.user.mandate : undefined;
  return {
    basis: null,
    filters: describeFilters(f),
    total,
    // Only mentioned when some results fit (a "0 fit" note on every answer is noise).
    mandateFits: m ? open.filter((l) => l.fits).length || null : null,
    rows: rows.map((l) => row(l.property, l.fits)),
    ...extra,
  };
}

const portalHref = (f: Filters, ctx: TurnContext) => `/portal${toQuery(f, ctx.d) ? `?${toQuery(f, ctx.d)}` : ""}`;

/** Named countries with no deal this user can see in full. */
const unlisted = (f: Filters, ctx: TurnContext) => f.countries.filter((c) => !ctx.places.countries.has(c));

function search(call: Extract<ToolCall, { tool: "search" }>, ctx: TurnContext): Executed {
  const { state, d } = ctx;
  const f = withPrefs(call.filters, ctx);
  const r = results(f, ctx);
  // Nothing recognised, and the words as typed found nothing: say so honestly.
  if (call.keywordOnly && r.all.length === 0) {
    return fixedFor(ctx)(
      "Sorry, I couldn't work out what you're looking for. Try naming a region, asset class, yield or price, " +
        'for example "logistics in Europe above 6%", "hotels in the Middle East under AED 500m" or "compare the top 2 offices in the UK".',
      { lastAction: "other" },
    );
  }
  const m = ctx.user.role === "investor" ? ctx.user.mandate : undefined;
  const basis = call.byMandate && m ? describeMandate(m) : null;
  const missing = unlisted(f, ctx);
  // Off-market deals are described by the app, never the AI: only what the
  // locked cards show (region, asset class, price guide), and how to open them.
  const reply = missing.length && !r.all.length ? unlistedReply(missing.length, ctx) : f.access && f.access !== "open" ? accessReply(f, r.all, ctx) : null;
  const query = toQuery(f, d);
  const note = [adjusted(call.adjustments), missing.length && r.all.length ? `${missing.length === 1 ? "One of the countries" : "Some of the countries"} you named has no openly listed opportunities.` : ""].filter(Boolean).join(" ");
  const rows = r.open.slice(0, 6);
  return {
    draft: reply
      ? { kind: "fixed", reply: [reply, note].filter(Boolean).join("\n\n") }
      : { kind: "results", action: "search", facts: facts(f, r.all.length, r.open, rows, ctx, { basis }), filters: f, note, offMarket: r.offMarket, analysis: !!call.analysis, deals: propertiesOf(rows), all: propertiesOf(r.open) },
    response: { href: portalHref(f, ctx), count: r.all.length },
    state: {
      ...state,
      filters: query,
      searches: withSearch(state.searches, state.filters, query),
      shownIds: resultIds(r.all),
      view: "results",
      // One open deal on screen: that is what "it" means next.
      focusId: r.open.length === 1 ? r.open[0].property.id : undefined,
      lastAction: "search",
      prefs: nextPrefs(ctx),
    },
  };
}

/**
 * A country with nothing openly listed. Worded the same whether or not an
 * off-market deal is there, so it can't be used to find one.
 */
function unlistedReply(n: number, ctx: TurnContext) {
  const where = n === 1 ? "the country" : "the countries";
  const locked = ctx.user.role === "investor" ? " Off-market deals show only their region until you sign an NDA, so I can't say whether one is in a particular country." : "";
  return `There are no openly listed opportunities in ${where} you asked about, and I haven't widened the search.${locked} I can look across the whole region or in another country instead.`;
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
function compareSearch(input: Filters, ctx: TurnContext, adjustments?: string[], analysis = false): Executed {
  const f = withPrefs(input, ctx);
  const r = results(f, ctx);
  if (!r.all.length && unlisted(f, ctx).length) return search({ tool: "search", filters: input, adjustments }, ctx);
  const picked = r.open.slice(0, Math.min(f.limit ?? MAX_COMPARE, MAX_COMPARE));
  const ids = picked.map((l) => l.property.id);
  let note = "";
  if (ctx.user.role !== "investor") note = "Side-by-side comparison is part of the investor view, so the results are shown in the portal instead.";
  else if (f.limit === 1) note = "Comparing needs at least two deals, so the top one is shown in the portal instead.";
  else if (ids.length < 2) note = "There are fewer than two open deals to compare, so the results are shown in the portal instead.";
  else if (f.limit && f.limit > MAX_COMPARE) note = `The compare view shows up to ${MAX_COMPARE} deals at once, so these are the first ${MAX_COMPARE}.`;
  note = [adjusted(adjustments), note].filter(Boolean).join(" ");
  const comparing = ctx.user.role === "investor" && f.limit !== 1 && ids.length >= 2;
  const rows = comparing ? picked : r.open.slice(0, 6);
  const query = toQuery(f, ctx.d);
  const base = { ...ctx.state, filters: query, searches: withSearch(ctx.state.searches, ctx.state.filters, query), shownIds: resultIds(r.all), prefs: nextPrefs(ctx) };
  const deals = propertiesOf(rows);
  return {
    draft: {
      kind: "results",
      action: comparing ? "compare" : "search",
      facts: facts(f, r.all.length, r.open, rows, ctx, comparing ? { ranking: rankingLine(deals) } : {}),
      filters: f,
      note,
      offMarket: r.offMarket,
      analysis,
      deals,
      // In a comparison, "the highest yield" means of the deals compared.
      all: comparing ? deals : propertiesOf(r.open),
    },
    response: comparing ? { href: `/compare?ids=${ids.join(",")}`, count: r.all.length } : { href: portalHref(f, ctx), count: r.all.length },
    state: comparing
      ? { ...base, comparedIds: ids, view: "compare", focusId: undefined, lastAction: "compare" }
      : { ...base, view: "results", focusId: r.open.length === 1 ? r.open[0].property.id : undefined, lastAction: "search" },
  };
}

/** "Compare the first two", "compare my saved deals": specific deals. */
function compareIds(ids: string[], ctx: TurnContext, analysis = false): Executed {
  const { state, user } = ctx;
  const fixed = fixedFor(ctx);
  const picked = pick(ids, ctx);
  const open = picked.filter(isOpen);
  const locked = picked.length - open.length;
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
  const deals = propertiesOf(chosen);
  return {
    draft: { kind: "results", action: "compare", facts: facts(f, chosen.length, chosen, chosen, ctx, { picked: true, ranking: rankingLine(deals) }), filters: f, note, offMarket: 0, analysis, deals, all: deals },
    response: { href: `/compare?ids=${deals.map((p) => p.id).join(",")}`, count: chosen.length },
    state: { ...state, comparedIds: deals.map((p) => p.id), view: "compare", focusId: undefined, lastAction: "compare" },
  };
}

// ─── Questions about specific deals ─────────────────────────────────────────

function explain(call: Extract<ToolCall, { tool: "explain" }>, ctx: TurnContext): Executed {
  const { state, user, req, d } = ctx;
  const fixed = (reply: string) => fixedFor(ctx)(reply, { lastAction: "explain" });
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
    // One locked deal becomes "it" too ("sign it", "arrange a call about it"): only its id is kept.
    const focusId = picked.length === 1 && call.about !== "saved" ? listingId(picked[0]) : state.focusId;
    return fixedFor(ctx)(
      call.about === "saved"
        ? `Your saved ${locked === 1 ? "deal is" : "deals are"} confidential. Sign the NDA to see the details, and I can then compare ${locked === 1 ? "it" : "them"} for you.`
        : `${picked.length === 1 ? "That is an off-market deal" : "Those are off-market deals"}. ${call.about === "this" ? "Sign the NDA on this page" : "Sign the NDA on its page"} to see the details, and I can then answer questions about ${picked.length === 1 ? "it" : "them"}.`,
      { lastAction: "explain", focusId },
    );
  }

  // The order the question asks for ("which has the highest yield?"), using the portal's own sort.
  const asked = parseMessage(req.message, parseFilters(new URLSearchParams(""), d), d).filters.sort;
  // "Why is the first one's yield higher?" asks for a reason, and one named deal has nothing to be ranked against.
  const ranking = !/\b(why|how come|explain)\b/i.test(req.message) && (call.ids.length > 1 || state.shownIds.length <= 1);
  const rank = ranking && asked !== d.sort && asked !== "match" ? asked : undefined;
  const ordered = rank ? (applyFilters(open, { ...parseFilters(new URLSearchParams(""), d), sort: rank }) as Open[]) : open;

  const m = user.role === "investor" ? user.mandate : undefined;
  const about =
    call.about === "saved"
      ? "the investor's favourites (deals they saved)"
      : call.about === "this"
        ? "the property the investor is looking at"
        : "the deals the investor is asking about, from their current results";
  const shown = ordered.slice(0, 6);
  const factsAbout: AboutFacts = {
    about,
    mandate: m ? describeMandate(m) : null,
    confidentialNotShown: locked,
    rank,
    rows: shown.map((l) => ({
      ...row(l.property, l.fits, shown.length <= 3),
      id: l.property.id,
      tenants: shown.length <= 3 ? l.property.tenants : undefined,
      highlights: l.property.highlights.slice(0, shown.length <= 3 ? 4 : 2),
      mandateCheck: m ? statedCriteria(mandateFit(l.property, m), m) : null,
    })),
  };
  return {
    draft: { kind: "about", facts: factsAbout, deals: propertiesOf(shown), factsOnly: !!call.factsOnly },
    response: { stay: true, ...(call.about === "saved" ? { href: "/favourites" } : {}), count: open.length },
    // The deal a one-deal answer (or the top of a ranking) is about becomes "it".
    state: { ...state, focusId: ordered.length === 1 || rank ? ordered[0].property.id : state.focusId, lastAction: "explain" },
  };
}

// ─── Favourites ─────────────────────────────────────────────────────────────

/** The deals a change to the favourites would really affect, by name. */
function favouriteOffer(action: "save" | "unsave", ids: string[], ctx: TurnContext): FavouriteProposal {
  const saved = new Set(ctx.req.saved ?? []);
  const deals = pick(ids, ctx).flatMap((l) => {
    if (saved.has(listingId(l)) === (action === "save")) return [];
    if (l.locked) return action === "unsave" ? [{ id: l.teaser.id, name: "an off-market deal" }] : [];
    return [{ id: l.property.id, name: l.property.name }];
  });
  return { action, deals };
}

const phrase = (o: FavouriteProposal) => `${o.action === "save" ? "add" : "remove"} ${o.deals.map((p) => p.name).join(" and ")} ${o.action === "save" ? "to" : "from"} your favourites`;

/** "Save the second one": offered here, carried out by the chat window after a "yes" (the favourites live in the browser). */
function favourites(action: "save" | "unsave", ids: string[], ctx: TurnContext): Executed {
  const fixed = fixedFor(ctx);
  const picked = pick(ids, ctx);
  if (ctx.user.role !== "investor") return fixed("Favourites are part of the investor view.", { lastAction: action });
  if (!picked.length) return fixed(`Which deal would you like to ${action === "save" ? "save" : "remove"}? Name it, or say for example "the first one".`, { lastAction: action });
  const offer = favouriteOffer(action, ids, ctx);
  const focusId = picked.length === 1 && !picked[0].locked ? picked[0].property.id : ctx.state.focusId;
  if (!offer.deals.length) {
    if (action === "save" && picked.every((l) => l.locked)) return fixed("That is an off-market deal. Sign the NDA on its page to see the details; you can save it there.", { lastAction: action });
    const names = picked.filter(isOpen).map((l) => l.property.name).join(" and ") || "That deal";
    return fixed(`${names} ${picked.length > 1 ? "are" : "is"} ${action === "save" ? "already" : "not"} in your favourites.`, { lastAction: action, focusId });
  }
  const skipped = action === "save" && picked.some((l) => l.locked) ? " Off-market deals are left out: they need an NDA first." : "";
  return fixed(`I can't ${action} anything without your go-ahead. Say "yes" and I'll ${phrase(offer)}.${skipped}`, { lastAction: action, focusId, favourites: { action, ids: offer.deals.map((x) => x.id) } }, { favourites: offer });
}

function unresolvedReply(call: Extract<ToolCall, { tool: "unresolved" }>, s: ConversationState) {
  const where = s.view === "compare" ? "comparison" : "results";
  if (call.problem === "no-earlier") return "This is the first search in our conversation, so there's no earlier one to go back to.";
  if (call.problem === "no-list") return "I'm not sure which deals you mean: there are no results yet. Try a search first, for example \"logistics in Europe above 6%\".";
  if (call.problem === "no-focus") return "Which deal do you mean? Name it, or point to it in your results, for example \"the first one\".";
  return call.listSize === 1 ? `There's only one deal in your current ${where}.` : `There are only ${call.listSize} deals in your current ${where}.`;
}

// ─── Calls and meetings ─────────────────────────────────────────────────────

function advisorOf(user: User) {
  const a = user.role === "investor" && user.advisorId ? findUserById(user.advisorId) : null;
  return a ? { name: a.name, first: a.name.split(" ")[0], text: `${a.name}, ${a.title}${a.phone ? ` (${a.phone})` : ""}` } : null;
}

/** The exact slot asked for, once there is a day and a time. Times without a zone are London time, and say so. */
function slotOf(x: ContactDetails): { date: string; time: string; tz: string; start: string } | "past" | null {
  if (!x.date || !x.time) return null;
  const tz = x.tz ?? ADVISOR_TZ;
  const start = zonedToUtc(x.date, x.time, tz);
  if (!start) return null;
  // The meetings system needs 15 minutes' notice.
  return Date.parse(start) < Date.now() + 15 * 60_000 ? "past" : { date: x.date, time: x.time, tz, start };
}

function proposalFor(details: ContactDetails, ctx: TurnContext): RequestProposal | null {
  const a = advisorOf(ctx.user);
  if (!a) return null;
  const l = details.propertyId ? ctx.listings.find((x) => listingId(x) === details.propertyId) : undefined;
  const slot = slotOf(details);
  return {
    // A viewing needs a deal the investor can see; before the NDA it is a call about it.
    topic: details.topic === "viewing" && l && !l.locked ? "viewing" : "call",
    when: describeWhen(details),
    propertyId: l ? listingId(l) : undefined,
    propertyName: l ? (l.locked ? "Off-market opportunity" : l.property.name) : undefined,
    advisorName: a.name,
    ...(slot && slot !== "past" ? { meeting: { date: slot.date, time: slot.time, tz: slot.tz, label: bothZones(slot.start, slot.tz) } } : {}),
  };
}

const whatFor = (p: RequestProposal) => (p.topic === "viewing" ? `a viewing of ${p.propertyName}` : `a call${p.propertyName ? ` about ${p.propertyName === "Off-market opportunity" ? "an off-market opportunity" : p.propertyName}` : ""}`);
const whenText = (p: RequestProposal) => (p.meeting ? `, ${p.meeting.label}` : p.when ? ` ${p.when}` : "");

const PROPOSE = "check the details below and press Send";

function askAnotherTime(ctx: TurnContext, details: ContactDetails): Executed {
  const kept = { topic: details.topic, propertyId: details.propertyId, tz: details.tz };
  return fixedFor(ctx)("That time has passed, or is less than 15 minutes away. What other day and time would suit you?", { pending: { kind: "contact", details: kept }, lastAction: "contact" });
}

async function contact(call: Extract<ToolCall, { tool: "contact" }>, ctx: TurnContext): Promise<Executed> {
  const { state, user } = ctx;
  const a = advisorOf(user);
  const done = (reply: string, next: Partial<ConversationState> = {}, response: Partial<AssistantResponse> = {}) => fixedFor(ctx)(reply, { lastAction: "contact", ...next }, response);
  if (!a) return done("I can't book calls or meetings. Client contact details and enquiries are in the staff area.");

  if (call.question === "status" || call.question === "cancel") {
    const known = await requestStatus(user, a.first, ctx);
    if (call.question === "cancel") {
      if (state.pending) return done("OK, I won't send that request. Nothing had been sent.", { pending: undefined });
      return done(known ? `I can't cancel or change a request from the chat. ${known.reply} You can manage it on your Meetings page, or ask ${a.text}.` : "You have no call or meeting request to cancel.", {}, known ? { href: "/meetings" } : {});
    }
    if (known) return done(known.reply, {}, known.href ? { href: known.href } : {});
  }

  // Build on the request already being put together, or start one.
  const base: ContactDetails = state.pending?.details ?? { topic: "call" };
  const fresh = Object.fromEntries(Object.entries(call.details).filter(([, v]) => v !== undefined)) as Partial<ContactDetails>;
  const details = mergeDetails(call.update ? base : { ...base, topic: fresh.topic ?? base.topic, propertyId: fresh.propertyId ?? base.propertyId }, call.update ? { ...fresh, topic: undefined, propertyId: undefined } : fresh);
  if (slotOf(details) === "past") return askAnotherTime(ctx, details);
  const proposal = proposalFor(details, ctx)!;
  // A viewing needs a property: say so, instead of quietly turning it into a call.
  const which = !details.propertyId && /\b(viewing|visit|tour)\b/i.test(ctx.req.message) ? " For a viewing, tell me which property first, by name or for example \"the first one\"." : "";
  const next = { pending: { kind: "contact" as const, details }, favourites: undefined, focusId: details.propertyId ?? state.focusId };
  const offer = (reply: string) => done(reply, next, { proposal });

  if (call.question === "status") return offer(`No, nothing has been booked or requested yet. I can send ${a.first} a request for you: ${PROPOSE}.`);
  if (call.question === "who") return offer(`Your advisor is ${a.text}. If you'd like a call, I can send ${a.first} a request: ${PROPOSE}.`);
  // With a day and a time it is a meeting request; without, the advisor is asked to call back with a time.
  const how = proposal.meeting
    ? `It goes to ${a.first} as a meeting request${details.tz ? "" : " (London time; tell me if you meant another time zone)"}, and nothing is booked until ${a.first} confirms.`
    : `${proposal.when ? "Give me an exact day and time to request that slot" : "When would suit you? Give me a day and a time"}, or send it as it is and ${a.first} will suggest one.`;
  if (call.update) return offer(`Got it: ${proposal.meeting ? `${proposal.when}, which is ${proposal.meeting.label}` : proposal.when || "noted"}. ${how} Say "yes" or ${PROPOSE}.`);
  return offer(`I can send ${a.text} a request for ${whatFor(proposal)}${whenText(proposal)}. ${how}${proposal.when ? ` Say "yes" or ${PROPOSE}.` : ""}${which}`);
}

/** Where the investor's latest request stands, from the meetings system and the enquiries inbox. */
async function requestStatus(user: User, advisor: string, ctx: TurnContext): Promise<{ reply: string; href?: string } | null> {
  const meetings = (await getMeetings(user.id)).filter((m) => m.investorId === user.id);
  const latest = meetings.filter(isOpenMeeting).sort((x, y) => x.start.localeCompare(y.start))[0] ?? meetings.sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];
  const sent = (await getEnquiries(user.id)).find((e) => !e.sample && e.via === "assistant");
  if (latest && (isOpenMeeting(latest) || !sent || latest.createdAt > sent.at)) return { reply: meetingStatus(latest, advisor, ctx), href: "/meetings" };
  if (!sent) return null;
  const review = await getStaffReview();
  const status = review.handled[sent.ref] ? `${advisor} has picked it up and will confirm the time with you directly.` : `${advisor} hasn't picked it up yet and will confirm the time with you directly.`;
  return { reply: `Your callback request${sent.when ? ` for ${sent.when}` : ""} (ref ${sent.ref}) reached ${advisor} ${timeAgo(sent.at)}. ${status} Nothing is booked until ${advisor} confirms.` };
}

function meetingStatus(m: Meeting, advisor: string, ctx: TurnContext) {
  const l = m.propertyId ? ctx.listings.find((x) => listingId(x) === m.propertyId) : undefined;
  const what = `${m.topic === "viewing" ? "viewing" : "call"}${l && !l.locked ? ` about ${l.property.name}` : ""}`;
  const at = bothZones(m.start, m.tz);
  if (isOpenMeeting(m)) {
    if (m.status === "confirmed") return `Yes: your ${what} with ${advisor} is confirmed for ${at}.`;
    if (m.status === "pending") return `Your request for a ${what} on ${at} (${m.id}) is waiting for ${advisor}'s answer. Nothing is booked until ${advisor} confirms.`;
    return `${advisor} has proposed ${at} for your ${what} (${m.id}). It isn't booked until you accept it on your Meetings page.`;
  }
  return `Your last request, a ${what} on ${at} (${m.id}): ${outcomeLabel(m).toLowerCase()}. Nothing else is booked.`;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Listings for these ids that this user may see (an off-market deal stays a teaser), in the given order. */
function pick(ids: string[], ctx: TurnContext): Listing[] {
  const byId = new Map(ctx.listings.map((l) => [listingId(l), l]));
  return [...new Set(ids)].flatMap((id) => byId.get(id) ?? []);
}

/** The sort order said in this message carries to the next new search ("cheapest first"). */
function nextPrefs(ctx: TurnContext): ConversationState["prefs"] {
  const own = ownSort(ctx);
  return { ...ctx.state.prefs, ...(own !== ctx.d.sort ? { sort: own } : {}) };
}

const ownSort = (ctx: TurnContext) => parseMessage(ctx.req.message, parseFilters(new URLSearchParams(""), ctx.d), ctx.d).filters.sort;

/** Applies an earlier sort preference to a search that doesn't set its own. */
function withPrefs(f: Filters, ctx: TurnContext): Filters {
  const { prefs } = ctx.state;
  return { ...f, sort: ownSort(ctx) === ctx.d.sort && f.sort === ctx.d.sort && prefs.sort ? prefs.sort : f.sort };
}

/** What the app changed on its own while applying the request, said plainly. */
function adjusted(a?: string[]) {
  return a?.length ? `I ${a.join(" and ")}.` : "";
}
