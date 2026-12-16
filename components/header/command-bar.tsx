"use client";

import { ArrowRight, Search, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AssistantPanel, EXAMPLES, useAssistant } from "@/components/assistant/assistant-panel";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { SearchItem } from "@/lib/search-index";
import { ASSET_CLASSES, REGIONS } from "@/lib/taxonomy";
import { cn } from "@/lib/utils";

/** A row either opens a page (href) or asks the assistant (ask). */
type Row = { key: string; href?: string; ask?: string; title: string; subtitle?: string; group: string };

/**
 * The "Ask about any opportunity… ⌘K" bar. Enter sends the question to the AI
 * assistant (which opens its panel and updates the portal). The rows below
 * still jump straight to a listing, region or asset class.
 * Ctrl+K / ⌘K opens it from any page.
 */
export function CommandBar({ items, userId }: { items: SearchItem[]; userId: string }) {
  const router = useRouter();
  const chat = useAssistant(userId);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const rows = useMemo<Row[]>(() => {
    const q = query.trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    const hit = (text: string) => words.every((w) => text.includes(w));
    const markets: Row[] = [
      ...REGIONS.map((r) => ({ key: `r-${r.id}`, href: `/portal?region=${r.id}`, title: r.label, group: "Regions" })),
      ...ASSET_CLASSES.map((a) => ({ key: `a-${a.id}`, href: `/portal?asset=${a.id}`, title: a.short, group: "Asset classes" })),
    ].filter((m) => !q || hit(m.title.toLowerCase()));
    const listings: Row[] = (q ? items.filter((i) => hit(i.text)) : items.slice(0, 5))
      .slice(0, 8)
      .map((i) => ({ key: i.href, href: i.href, title: i.title, subtitle: i.subtitle, group: q ? "Opportunities" : "Suggested" }));
    const ask: Row[] = q
      ? [{ key: "ask", ask: query.trim(), title: `Ask the assistant: “${query.trim()}”`, group: "Assistant" }]
      : EXAMPLES.slice(0, 2).map((e) => ({ key: `ex-${e}`, ask: e, title: e, group: "Ask the assistant" }));
    return [...ask, ...listings, ...markets.slice(0, q ? 6 : 14)];
  }, [items, query]);

  const go = (row: Row | undefined) => {
    if (!row) return;
    setOpen(false);
    setQuery("");
    if (row.ask) void chat.ask(row.ask);
    else if (row.href) router.push(row.href);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => (chat.open ? chat.setOpen(false) : setOpen(true))}
        className="hidden h-10 w-full items-center gap-2.5 rounded-lg border bg-white px-3 text-left text-sm text-muted-foreground transition-colors hover:border-ink/40 md:flex"
      >
        <Sparkles className="size-4 shrink-0 text-crimson" aria-hidden />
        <span className="flex-1 truncate">Ask about any opportunity…</span>
        <kbd className="rounded border px-1.5 font-sans text-[11px] text-muted-foreground">⌘K</kbd>
      </button>
      {/* Phones: an icon in the header instead of the full bar. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open search"
        className="flex size-10 items-center justify-center rounded-full text-ink transition-colors hover:bg-warm md:hidden"
      >
        <Search className="size-5" aria-hidden />
      </button>

      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setQuery("");
        }}
      >
        <DialogContent showCloseButton={false} className="top-[18%] translate-y-0 gap-0 overflow-hidden rounded-panel p-0 sm:max-w-xl">
          <DialogTitle className="sr-only">Search opportunities</DialogTitle>
          <DialogDescription className="sr-only">
            Search by name, city, asset class or tenant, or jump to a region.
          </DialogDescription>
          <div className="flex items-center gap-3 border-b px-4">
            <Search className="size-4 text-muted-foreground" aria-hidden />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => Math.min(a + 1, rows.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => Math.max(a - 1, 0));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  go(rows[active]);
                }
              }}
              placeholder="Ask a question, or search a property, city or tenant…"
              aria-label="Search opportunities"
              className="h-14 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted-foreground"
            />
          </div>
          <ul role="listbox" className="max-h-[min(60vh,440px)] overflow-y-auto py-2">
            {rows.length === 0 && <li className="px-4 py-6 text-sm text-muted-foreground">No matches.</li>}
            {rows.map((r, i) => (
              <li key={r.key}>
                {(i === 0 || rows[i - 1].group !== r.group) && (
                  <p className="px-4 pb-1 pt-3 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    {r.group}
                  </p>
                )}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(r)}
                  className={cn(
                    "flex w-full items-center gap-3 px-4 py-2.5 text-left",
                    i === active && "bg-warm-2",
                  )}
                >
                  {r.ask && <Sparkles className="size-4 shrink-0 text-crimson" aria-hidden />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{r.title}</span>
                    {r.subtitle && <span className="block truncate text-xs text-muted-foreground">{r.subtitle}</span>}
                  </span>
                  {i === active && <ArrowRight className="size-4 text-crimson" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
          <p className="border-t bg-warm-2 px-4 py-2.5 text-[11px] text-muted-foreground">
            Enter asks the assistant. ↑↓ to jump to a listing, region or asset class instead.
          </p>
        </DialogContent>
      </Dialog>
      <AssistantPanel chat={chat} />
    </>
  );
}
