"use client";

import { ArrowRight, Check, Loader2, Phone, RotateCcw, SendHorizontal, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { readShortlist } from "@/components/property/use-shortlist";
import type { AssistantResponse, ChatTurn, RequestProposal } from "@/lib/assistant/types";
import { withCurrentView } from "@/lib/portal-view";
import { cn } from "@/lib/utils";

// The assistant's chat panel. It slides in from the right and stays open while
// the portal behind it updates. The conversation is kept for this browser tab
// (session storage, per user), so it survives moving between pages.

type Msg = ChatTurn & {
  href?: string;
  count?: number;
  source?: AssistantResponse["source"];
  error?: boolean;
  stay?: boolean;
  /** A call or viewing request offered by the assistant, and what the investor did with it. */
  proposal?: RequestProposal;
  requestState?: "sent" | "cancelled";
};
type State = { open: boolean; turns: Msg[] };

const EMPTY: State = { open: false, turns: [] };
const key = (userId: string) => `kf_chat_${userId}`;
const listeners = new Set<() => void>();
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

  const set = (patch: Partial<State>) => write(userId, { ...read(userId), ...patch });

  async function ask(message: string) {
    const text = message.trim();
    if (!text || pending) return;
    const before = read(userId).turns;
    write(userId, { open: true, turns: [...before, { role: "user", text }] });
    setPending(true);

    // Follow-ups refine what the portal is showing (or the last answer's results).
    const lastPortal = [...before].reverse().find((t) => t.href?.startsWith("/portal"))?.href;
    const current =
      window.location.pathname === "/portal"
        ? window.location.search
        : (lastPortal?.split("?")[1] ?? "");

    let reply: Msg;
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
        }),
      });
      const data = (await res.json()) as AssistantResponse & { error?: string };
      reply = res.ok
        ? {
            role: "assistant",
            text: data.reply,
            href: data.href,
            count: data.count,
            source: data.source,
            stay: data.stay,
            proposal: data.proposal,
          }
        : { role: "assistant", text: data.error ?? "Something went wrong. Please try again.", error: true };
    } catch {
      reply = { role: "assistant", text: "I couldn't reach the server. Check your connection and try again.", error: true };
    }
    write(userId, { open: true, turns: [...read(userId).turns, reply] });
    setPending(false);
    // Show the results: the portal reads its filters from the address, so the
    // grid, chips and counts update to match the answer.
    const href = !reply.stay && reply.href && withCurrentView(reply.href);
    if (href && href !== window.location.pathname + window.location.search) router.push(href);
  }

  /** Marks the offered request on turn `index` as sent or cancelled. */
  const settle = (index: number, requestState: Msg["requestState"], extra?: Msg) => {
    const turns = read(userId).turns.map((t, i) => (i === index ? { ...t, requestState } : t));
    write(userId, { ...read(userId), turns: extra ? [...turns, extra] : turns });
  };

  /** "Send request": only now does anything reach the advisor. */
  async function sendRequest(index: number, when: string) {
    const p = read(userId).turns[index]?.proposal;
    if (!p || pending) return;
    setPending(true);
    let reply: Msg;
    let ok = false;
    try {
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
    }
    settle(index, ok ? "sent" : undefined, reply);
    setPending(false);
  }

  return {
    open: state.open,
    turns: state.turns,
    pending,
    ask,
    sendRequest,
    cancelRequest: (index: number) => settle(index, "cancelled"),
    setOpen: (open: boolean) => set({ open }),
    reset: () => write(userId, { open: true, turns: [] }),
  };
}

export const EXAMPLES = [
  "Show me all logistics assets in Europe yielding above 6.5%",
  "What hotels are available in the Middle East below AED 500 million?",
  "Compare the three highest-yielding office assets in the UK",
  "Logistics in Europe between €50m and €150m, above 6%, excluding leasehold",
];

export function AssistantPanel({ chat }: { chat: ReturnType<typeof useAssistant> }) {
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const { open, turns, pending, ask, setOpen, reset } = chat;

  useEffect(() => {
    if (open) inputRef.current?.focus();
    // On wide screens the page makes room for the panel instead of hiding behind it.
    document.documentElement.classList.toggle("kf-assistant-open", open);
    return () => document.documentElement.classList.remove("kf-assistant-open");
  }, [open]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [turns.length, pending]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  if (!open) return null;

  const send = (text: string) => {
    void ask(text);
    setDraft("");
  };

  return (
    <aside
      aria-label="Investment assistant"
      className="fixed inset-x-0 bottom-0 top-[68px] z-40 flex flex-col border-l border-line bg-white shadow-[-12px_0_40px_rgba(0,0,0,0.12)] animate-in fade-in slide-in-from-right-4 duration-200 motion-reduce:animate-none md:left-auto md:w-[420px]"
    >
      <header className="flex items-center gap-3 border-b border-line px-5 py-3.5">
        <span className="flex size-8 items-center justify-center rounded-full bg-crimson/10">
          <Sparkles className="size-4 text-crimson" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-sans text-sm font-semibold text-ink">Investment assistant</h2>
          <p className="text-[11px] text-muted-foreground">Answers only from the live listings you can see</p>
        </div>
        {turns.length > 0 && (
          <button
            type="button"
            onClick={reset}
            className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-warm-2 hover:text-ink"
            aria-label="New conversation"
            title="New conversation"
          >
            <RotateCcw className="size-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-warm-2 hover:text-ink"
          aria-label="Close assistant"
        >
          <X className="size-4" />
        </button>
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5" aria-live="polite">
        {turns.length === 0 && (
          <div>
            <p className="text-sm leading-relaxed text-ink">
              Ask in your own words. I turn the question into filters, the portal shows the matching
              deals, and I summarise them. I never invent properties or figures.
            </p>
            <p className="mt-5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Try</p>
            <ul className="mt-2 space-y-2">
              {EXAMPLES.map((q) => (
                <li key={q}>
                  <button
                    type="button"
                    onClick={() => send(q)}
                    className="w-full rounded-lg border border-line px-3 py-2.5 text-left text-[13px] text-ink transition-colors hover:border-ink/40 hover:bg-warm-2"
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
            <p key={i} className="ml-10 rounded-panel rounded-br-md bg-warm px-4 py-2.5 text-sm text-ink">
              {t.text}
            </p>
          ) : (
            <div key={i} className="mr-4">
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
                        : `View ${t.count === 1 ? "1 result" : `${t.count ?? ""} results`}`}
                  <ArrowRight className="size-3.5" />
                </Link>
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
              {t.source === "fallback" && (
                <p className="mt-1 text-[11px] text-muted-foreground">Answered by the built-in search (no AI)</p>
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
        className="border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        <div className="flex items-end gap-2 rounded-lg border border-border px-3 py-2 focus-within:border-ink">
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
  );
}

/** A reply: paragraphs, with lines starting "- " shown as a list. Plain text only (no HTML). */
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
      </dl>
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
        Goes to your advisor&apos;s enquiries inbox. They confirm the time with you.
      </p>
    </form>
  );
}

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
