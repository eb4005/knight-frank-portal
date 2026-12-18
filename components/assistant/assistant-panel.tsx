"use client";

import { ArrowRight, Check, Heart, Loader2, MessageSquare, Phone, RotateCcw, SendHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { requestMeetingAction } from "@/app/actions/meetings";
import { Logo } from "@/components/brand/logo";
import { readShortlist, setSaved } from "@/components/property/use-shortlist";
import type { ConversationState } from "@/lib/assistant/state";
import type { AssistantResponse, ChatTurn, FavouriteProposal, RequestProposal } from "@/lib/assistant/types";
import { withCurrentView } from "@/lib/portal-view";
import { cn } from "@/lib/utils";

// The assistant's chat window. It floats in the bottom-right corner and stays
// open while the portal behind it updates. The conversation is kept for this browser tab
// (session storage, per user), so it survives moving between pages.

type Msg = ChatTurn & {
  href?: string;
  count?: number;
  source?: AssistantResponse["source"];
  error?: boolean;
  stay?: boolean;
  /** A call or viewing request offered by the assistant, and what the investor did with it. */
  proposal?: RequestProposal;
  /** A change to the favourites offered by the assistant. */
  favourites?: FavouriteProposal;
  /** "replaced": a later message updated this request (only the newest one can be sent). */
  requestState?: "sent" | "cancelled" | "replaced";
  query?: string;
  action?: "search" | "compare";
};
/** `conv`: the conversation state from the last answer (see lib/assistant/state.ts); the server re-checks it. */
type State = { open: boolean; turns: Msg[]; conv?: ConversationState };

const EMPTY: State = { open: false, turns: [] };
const key = (userId: string) => `kf_chat_${userId}`;
const listeners = new Set<() => void>();
/** One request or change at a time per user, whatever is pressed or typed meanwhile. */
const sending = new Set<string>();
let cache: { raw: string | null; state: State } = { raw: null, state: EMPTY };

function read(userId: string): State {
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(key(userId));
  } catch {
    // storage blocked: the chat still works, it just won't survive navigation
  }
  if (raw === cache.raw) return cache.state;
  let state = EMPTY;
  try {
    state = raw ? { ...EMPTY, ...(JSON.parse(raw) as State) } : EMPTY;
  } catch {}
  cache = { raw, state };
  return state;
}

function write(userId: string, next: State) {
  const raw = JSON.stringify({ ...next, turns: next.turns.slice(-20) });
  try {
    sessionStorage.setItem(key(userId), raw);
    cache = { raw, state: next };
  } catch {
    cache = { raw: null, state: next };
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Chat state plus the actions the header and panel need. */
export function useAssistant(userId: string) {
  const state = useSyncExternalStore(subscribe, () => read(userId), () => EMPTY);
  const router = useRouter();
  const [pending, setPending] = useState(false);
  /** The page an answer is opening, until it has opened. */
  const opening = useRef<{ from: string; at: number } | null>(null);

  const set = (patch: Partial<State>) => write(userId, { ...read(userId), ...patch });

  async function ask(message: string) {
    const text = message.trim();
    if (!text || pending || sending.has(userId)) return;
    const before = read(userId).turns;
    const conv = read(userId).conv;
    write(userId, { ...read(userId), open: true, turns: [...before, { role: "user", text }] });
    setPending(true);

    // Follow-ups refine what the portal is showing, or else the last answer's
    // search (also when that answer opened the compare view).
    const last = [...before].reverse().find((t) => t.role === "assistant" && !t.error && (t.query != null || t.href));
    const lastQuery = last?.query ?? (last?.href?.startsWith("/portal") ? (last.href.split("?")[1] ?? "") : "");
    // Typed before the last answer's page has opened: that page is the one meant, not the one being left.
    const { pathname, search } = window.location;
    const leaving = opening.current && opening.current.from === pathname + search && Date.now() - opening.current.at < 8_000;
    const current = pathname === "/portal" && !leaving ? search : lastQuery;

    let reply: Msg;
    let autoSend = false;
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          current,
          history: before.filter((t) => !t.error).map(({ role, text }) => ({ role, text })),
          saved: readShortlist(userId),
          viewing: /^\/property\/([a-z0-9-]+)\/?$/.exec(window.location.pathname)?.[1],
          lastAction: last?.action,
          state: conv,
        }),
      });
      const data = (await res.json()) as AssistantResponse & { error?: string };
      if (res.ok && data.state) write(userId, { ...read(userId), conv: data.state });
      autoSend = res.ok && !!data.autoSend;
      reply = res.ok
        ? {
            role: "assistant",
            text: data.reply,
            href: data.href,
            count: data.count,
            source: data.source,
            stay: data.stay,
            proposal: data.proposal,
            favourites: data.favourites,
            query: data.query,
            action: data.action,
          }
        : { role: "assistant", text: data.error ?? "Something went wrong. Please try again.", error: true };
    } catch {
      reply = { role: "assistant", text: "I couldn't reach the server. Check your connection and try again.", error: true };
    }
    // A newer offer replaces the earlier cards, and an offer dropped in words
    // ("no") can't be sent later from its card: only one thing is ever waiting.
    const now = reply.error ? undefined : read(userId).conv;
    const earlier = read(userId).turns.map((t) => {
      if (t.requestState || reply.error || !(t.proposal || t.favourites)) return t;
      if (t.proposal ? reply.proposal : reply.favourites) return { ...t, requestState: "replaced" as const };
      return (t.proposal ? now?.pending : now?.favourites) ? t : { ...t, requestState: "cancelled" as const };
    });
    write(userId, { ...read(userId), open: true, turns: [...earlier, reply] });
    setPending(false);
    // "Yes" to a pending request: send it, exactly as if Send had been pressed.
    if (autoSend && (reply.proposal || reply.favourites)) {
      const at = read(userId).turns.length - 1;
      if (reply.proposal) await sendRequest(at, reply.proposal.when);
      else changeFavourites(at);
      return;
    }
    // Show the results: the portal reads its filters from the address, so the
    // grid, chips and counts update to match the answer.
    const href = !reply.stay && reply.href && withCurrentView(reply.href);
    const from = window.location.pathname + window.location.search;
    if (href && href !== from) {
      opening.current = { from, at: Date.now() };
      router.push(href);
    }
  }

  /** Marks the offered request on turn `index` as sent or cancelled. */
  const settle = (index: number, requestState: Msg["requestState"], extra?: Msg) => {
    const turns = read(userId).turns.map((t, i) => (i === index ? { ...t, requestState } : t));
    // Sent or cancelled with the buttons: nothing is waiting for a "yes" any more.
    const conv = read(userId).conv;
    const was = turns[index];
    const settled = requestState && conv ? { ...conv, ...(was?.favourites ? { favourites: undefined } : { pending: undefined }) } : conv;
    write(userId, { ...read(userId), turns: extra ? [...turns, extra] : turns, conv: settled });
  };

  /** "Save": changes the favourites with the same code as the hearts, and says so only once the browser has kept it. */
  function changeFavourites(index: number) {
    const t = read(userId).turns[index];
    const f = t?.favourites;
    if (!f || t.requestState) return;
    const names = f.deals.map((p) => p.name).join(" and ");
    const ok = setSaved(userId, f.deals.map((p) => p.id), f.action === "save");
    settle(
      index,
      ok ? "sent" : undefined,
      ok
        ? { role: "assistant", text: f.action === "save" ? `Added ${names} to your favourites.` : `Removed ${names} from your favourites.`, href: "/favourites", stay: true, source: "app" }
        : { role: "assistant", text: "Your browser didn't keep that change, so your favourites are as they were. Try the heart on the deal's card.", error: true },
    );
  }

  /** "Send request": only now does anything reach the advisor. A request is sent once, however often it is pressed. */
  async function sendRequest(index: number, when: string) {
    const turn = read(userId).turns[index];
    const p = turn?.proposal;
    if (!p || turn.requestState || sending.has(userId)) return;
    sending.add(userId);
    setPending(true);
    let reply: Msg;
    let ok = false;
    try {
      if (p.meeting) {
        ({ ok, reply } = await sendMeeting(p, p.meeting));
        return settle(index, ok ? "sent" : undefined, reply);
      }
      const res = await fetch("/api/assistant/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: p.topic, when, propertyId: p.propertyId }),
      });
      const data = (await res.json()) as { ref?: string; advisor?: { name: string }; error?: string };
      ok = res.ok && !!data.ref;
      const first = (data.advisor?.name ?? p.advisorName).split(" ")[0];
      reply = ok
        ? {
            role: "assistant",
            text: `Sent to ${data.advisor?.name ?? p.advisorName} (ref ${data.ref}).${when ? ` Preferred time: ${when}.` : ""} ${first} will confirm the time with you; nothing is booked until then.`,
            source: "app",
          }
        : { role: "assistant", text: data.error ?? "The request couldn't be sent. Please try again.", error: true };
    } catch {
      reply = { role: "assistant", text: "I couldn't reach the server. Check your connection and try again.", error: true };
    } finally {
      sending.delete(userId);
      setPending(false);
    }
    settle(index, ok ? "sent" : undefined, reply);
  }

  return {
    open: state.open,
    turns: state.turns,
    pending,
    ask,
    sendRequest,
    changeFavourites,
    cancelRequest: (index: number) => settle(index, "cancelled"),
    setOpen: (open: boolean) => set({ open }),
    reset: () => write(userId, { open: true, turns: [], conv: undefined }),
  };
}

/** A request with an exact time goes to the same meetings system as the Meetings page. */
async function sendMeeting(p: RequestProposal, m: NonNullable<RequestProposal["meeting"]>): Promise<{ ok: boolean; reply: Msg }> {
  const form = new FormData();
  for (const [k, v] of Object.entries({ date: m.date, time: m.time, tz: m.tz, duration: "30", topic: p.topic, propertyId: p.propertyId ?? "" })) form.set(k, v);
  const res = await requestMeetingAction(undefined, form);
  const first = p.advisorName.split(" ")[0];
  return res?.ok
    ? { ok: true, reply: { role: "assistant", text: `Your meeting request for ${m.label} has gone to ${p.advisorName}. Nothing is booked until ${first} confirms; you can follow it on your Meetings page.`, href: "/meetings", stay: true, source: "app" } }
    : { ok: false, reply: { role: "assistant", text: res?.error ?? "The request couldn't be sent. Please try again.", error: true } };
}

export const EXAMPLES = [
  "Show me all logistics assets in Europe yielding above 6.5%",
  "What hotels are available in the Middle East below AED 500 million?",
  "Compare the three highest-yielding office assets in the UK",
  "Logistics in Europe between €50m and €150m, above 6%, excluding leasehold",
];

/** Clears every saved conversation in this tab. Called on sign-out and on the sign-in page. */
export function clearChats() {
  try {
    for (const k of Object.keys(sessionStorage)) if (k.startsWith("kf_chat_")) sessionStorage.removeItem(k);
  } catch {}
  listeners.forEach((l) => l());
}

/** First questions offered in an empty chat. Investors also get one about their own mandate. */
const MANDATE_QUESTION = "Which opportunities suit my mandate?";

/**
 * The assistant as a small chat window: a round Knight Frank button in the
 * bottom-right corner of every page opens it, and it floats over the page.
 */
export function AssistantPanel({ chat, investor = false }: { chat: ReturnType<typeof useAssistant>; investor?: boolean }) {
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const { open, turns, pending, ask, setOpen, reset } = chat;
  const starters = investor ? [MANDATE_QUESTION, ...EXAMPLES.slice(0, 2)] : EXAMPLES.slice(0, 3);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [turns.length, pending, open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  const send = (text: string) => {
    void ask(text);
    setDraft("");
  };

  return (
    <>
      {/* The launcher. It stays above the compare bar when that is showing. */}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={open ? "Close the investment assistant" : "Open the investment assistant"}
        aria-expanded={open}
        title={open ? "Close" : "Ask Knight Frank"}
        data-assistant-launcher
        className={cn(
          "fixed right-5 bottom-[calc(20px+var(--kf-dock,0px))] z-50 flex size-14 items-center justify-center rounded-full bg-crimson text-white shadow-[0_10px_30px_rgba(208,16,58,0.35)] transition-[background-color,transform] duration-200 hover:bg-crimson-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson motion-safe:hover:scale-105",
          open && "max-sm:hidden",
        )}
      >
        {open ? <X className="size-6" aria-hidden /> : <MessageSquare className="size-6" aria-hidden />}
      </button>

      {open && (
        <aside
          aria-label="Investment assistant"
          className="fixed inset-x-2 bottom-2 top-[76px] z-50 flex flex-col overflow-hidden rounded-[14px] border border-line bg-white shadow-[0_24px_60px_rgba(32,35,32,0.22)] animate-in fade-in slide-in-from-bottom-3 duration-200 motion-reduce:animate-none sm:inset-x-auto sm:right-5 sm:top-auto sm:bottom-[calc(88px+var(--kf-dock,0px))] sm:h-[min(620px,calc(100dvh-180px-var(--kf-dock,0px)))] sm:w-[390px]"
        >
          <header className="flex items-center gap-3 border-b-2 border-crimson bg-ink px-4 py-3.5 text-white">
            <Logo tone="white" className="h-7" />
            <div className="min-w-0 flex-1 border-l border-white/20 pl-3">
              <h2 className="font-heading text-[16px] leading-tight">Investment assistant</h2>
              <p className="truncate text-[11px] text-white/65">Answers only from live listings</p>
            </div>
            {turns.length > 0 && (
              <button
                type="button"
                onClick={reset}
                className="flex size-8 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                aria-label="New conversation"
                title="New conversation"
              >
                <RotateCcw className="size-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex size-8 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Close assistant"
            >
              <X className="size-4" />
            </button>
          </header>

          <div className="flex-1 space-y-4 overflow-y-auto bg-[#faf9f6] px-4 py-5" aria-live="polite">
            {turns.length === 0 && (
              <div>
                <Bubble>
                  Welcome to Capital Access. Ask in your own words: I search the live listings, show the
                  matching deals and summarise them. I never invent properties or figures.
                </Bubble>
                <p className="mt-5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Try asking</p>
                <ul className="mt-2 space-y-2">
                  {starters.map((q) => (
                    <li key={q}>
                      <button
                        type="button"
                        onClick={() => send(q)}
                        className="w-full rounded-[10px] border border-line bg-white px-3 py-2.5 text-left text-[13px] text-ink transition-colors duration-150 hover:border-crimson/50 hover:text-crimson"
                      >
                        {q}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {turns.map((t, i) =>
              t.role === "user" ? (
                <p key={i} className="ml-10 rounded-[12px] rounded-br-[4px] bg-ink px-3.5 py-2.5 text-sm text-white">
                  {t.text}
                </p>
              ) : (
                <div key={i} className="mr-6">
                  <Bubble>
                    <ReplyText text={t.text} error={t.error} />
                    {t.href && (
                      <Link
                        href={t.href}
                        className="mt-2 inline-flex items-center gap-1 text-[13px] font-medium text-crimson underline-offset-4 hover:underline"
                      >
                        {t.href.startsWith("/compare")
                          ? "Open the comparison"
                          : t.href.startsWith("/favourites")
                            ? "Open your favourites"
                            : t.href.startsWith("/property/")
                              ? "Open the property"
                              : t.href.startsWith("/meetings")
                                ? "Open your meetings"
                                : `View ${t.count === 1 ? "1 result" : `${t.count ?? ""} results`}`}
                        <ArrowRight className="size-3.5" />
                      </Link>
                    )}
                  </Bubble>
                  {t.favourites && (
                    <FavouriteCard
                      change={t.favourites}
                      state={t.requestState}
                      pending={chat.pending}
                      onConfirm={() => chat.changeFavourites(i)}
                      onCancel={() => chat.cancelRequest(i)}
                    />
                  )}
                  {t.proposal && (
                    <RequestCard
                      proposal={t.proposal}
                      state={t.requestState}
                      pending={chat.pending}
                      onSend={(when) => chat.sendRequest(i, when)}
                      onCancel={() => chat.cancelRequest(i)}
                    />
                  )}
                </div>
              ),
            )}

            {pending && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Searching the listings…
              </p>
            )}
            <div ref={endRef} />
          </div>

          <form
            className="border-t border-line bg-white p-3"
            onSubmit={(e) => {
              e.preventDefault();
              send(draft);
            }}
          >
            <div className="flex items-end gap-2 rounded-[10px] border border-border px-3 py-2 focus-within:border-ink">
              <textarea
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send(draft);
                  }
                }}
                rows={1}
                maxLength={500}
                placeholder={turns.length ? "Refine: “now only freehold”…" : "Ask about any opportunity…"}
                aria-label="Ask the assistant"
                className="max-h-32 min-h-6 flex-1 resize-none bg-transparent py-1 text-sm text-ink outline-none placeholder:text-muted-foreground [field-sizing:content]"
              />
              <button
                type="submit"
                disabled={!draft.trim() || pending}
                aria-label="Send"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-crimson text-white transition-colors hover:bg-crimson-dark disabled:opacity-40"
              >
                <SendHorizontal className="size-4" />
              </button>
            </div>
          </form>
        </aside>
      )}
    </>
  );
}

/** An assistant message: a white bubble with the Knight Frank mark beside it. */
function Bubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-crimson">
        {/* The four squares of the Knight Frank logo. */}
        <svg viewBox="20 20 234 234" aria-hidden className="size-3.5 fill-white">
          <polygon points="98.2,20.9 20.5,20.9 20.5,98 59.6,136.9 137.4,59.8" />
          <polygon points="20.5,175.8 20.5,253 98.2,253 137.4,214.1 59.6,136.9" />
          <polygon points="176.5,253 253.8,253 253.8,175.2 215.2,136.9 137.4,214.1" />
          <polygon points="137.4,59.8 215.2,136.9 253.8,98.6 253.8,20.9 176.5,20.9" />
        </svg>
      </span>
      <div className="min-w-0 flex-1 rounded-[12px] rounded-tl-[4px] border border-line bg-white px-3.5 py-2.5 text-sm leading-relaxed text-ink">
        {children}
      </div>
    </div>
  );
}

/** The assistant's offer to change the favourites. Nothing changes until the investor agrees. */
function FavouriteCard({ change, state, pending, onConfirm, onCancel }: { change: FavouriteProposal; state?: Msg["requestState"]; pending: boolean; onConfirm: () => void; onCancel: () => void }) {
  const save = change.action === "save";
  if (state) {
    const text = { sent: save ? "Saved to your favourites" : "Removed from your favourites", cancelled: "Cancelled, your favourites are unchanged.", replaced: "Updated below." }[state];
    return <p className="mt-2 text-xs text-muted-foreground">{text}</p>;
  }
  return (
    <div data-favourite-card className="mt-3 rounded-panel border border-line bg-white p-4">
      <p className="flex items-center gap-2 text-sm font-medium text-ink">
        <Heart className="size-4 text-crimson" /> {save ? "Add to favourites" : "Remove from favourites"}
      </p>
      <p className="mt-2 text-[13px] text-ink">{change.deals.map((p) => p.name).join(", ")}</p>
      <div className="mt-3 flex items-center gap-2">
        <button type="button" onClick={onConfirm} disabled={pending} className="h-9 rounded-lg bg-crimson px-3.5 text-sm font-medium text-white hover:bg-crimson-dark disabled:opacity-60">
          {save ? "Save" : "Remove"}
        </button>
        <button type="button" onClick={onCancel} className="h-9 rounded-lg px-3 text-sm text-muted-foreground hover:text-ink">
          Cancel
        </button>
      </div>
    </div>
  );
}

/** The assistant's offer to send a call or viewing request. Nothing is sent until "Send request". */
function RequestCard({
  proposal: p,
  state,
  pending,
  onSend,
  onCancel,
}: {
  proposal: RequestProposal;
  state?: Msg["requestState"];
  pending: boolean;
  onSend: (when: string) => void;
  onCancel: () => void;
}) {
  const [when, setWhen] = useState(p.when);
  const title = p.topic === "viewing" ? "Request a viewing" : "Request a call";
  if (state === "cancelled") return <p className="mt-2 text-xs text-muted-foreground">{title}: cancelled, nothing was sent.</p>;
  if (state === "replaced") return <p className="mt-2 text-xs text-muted-foreground">{title}: updated below.</p>;
  if (state === "sent") {
    return (
      <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-ink">
        <Check className="size-3.5 text-crimson" /> {title}: sent to {p.advisorName}
      </p>
    );
  }
  return (
    <form
      data-request-card
      onSubmit={(e) => {
        e.preventDefault();
        onSend(when.trim());
      }}
      className="mt-3 rounded-panel border border-line bg-white p-4"
    >
      <p className="flex items-center gap-2 text-sm font-medium text-ink">
        <Phone className="size-4 text-crimson" /> {title}
      </p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[13px]">
        <dt className="text-muted-foreground">With</dt>
        <dd className="text-ink">{p.advisorName}</dd>
        <dt className="text-muted-foreground">About</dt>
        <dd className="text-ink">{p.propertyName ?? "General (no specific property)"}</dd>
        {p.meeting && (
          <>
            <dt className="text-muted-foreground">When</dt>
            <dd data-meeting-time className="text-ink">{p.meeting.label}</dd>
          </>
        )}
      </dl>
      {!p.meeting && (
        <label className="mt-3 block text-[13px] text-muted-foreground">
          Preferred time
          <input
            value={when}
            onChange={(e) => setWhen(e.target.value)}
            maxLength={60}
            placeholder="e.g. today at 14:50"
            className="mt-1 h-9 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none placeholder:text-muted-foreground/60 focus-visible:border-ink"
          />
        </label>
      )}
      <div className="mt-3 flex items-center gap-2">
        <button
          type="submit"
          disabled={pending}
          className="h-9 rounded-lg bg-crimson px-3.5 text-sm font-medium text-white hover:bg-crimson-dark disabled:opacity-60"
        >
          Send request
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="h-9 rounded-lg px-3 text-sm text-muted-foreground hover:text-ink"
        >
          Cancel
        </button>
      </div>
      <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
        {p.meeting ? "Goes to your advisor as a meeting request. To change the time, just tell me." : "Goes to your advisor's enquiries inbox. They confirm the time with you."}
      </p>
    </form>
  );
}

/** A reply: paragraphs, with lines starting "- " shown as a list. Plain text only (no HTML). */
function ReplyText({ text, error }: { text: string; error?: boolean }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const item = /^[-•*]\s+/.test(line);
    const last = blocks.at(-1);
    if (last && last.list === item && item) last.lines.push(line.replace(/^[-•*]\s+/, ""));
    else blocks.push({ list: item, lines: [item ? line.replace(/^[-•*]\s+/, "") : line] });
  }
  return (
    <div data-reply className={cn("space-y-2 text-sm leading-relaxed", error ? "text-destructive" : "text-ink")}>
      {blocks.map((b, i) =>
        b.list ? (
          <ul key={i} className="space-y-1.5 border-l-2 border-crimson/40 pl-3">
            {b.lines.map((l, j) => (
              <li key={j}>{l}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{b.lines[0]}</p>
        ),
      )}
    </div>
  );
}
