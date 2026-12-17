"use client";

import { X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { compareRows } from "@/components/compare/rows";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Mandate, Property } from "@/lib/types";

// "Compare" on the opportunity cards. The picks are kept for this browser tab
// (sessionStorage) and are separate from Favourites. A slim dock at the bottom
// shows them; "Compare investments" opens the comparison in a dialog on top of
// the Opportunities page, so the address, filters and scroll position stay put.

export const COMPARE_MAX = 4;
const KEY = "kf_compare";
const listeners = new Set<() => void>();
let cache: { raw: string | null; ids: string[] } = { raw: null, ids: [] };

function read(): string[] {
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(KEY);
  } catch {
    raw = cache.raw;
  }
  if (raw !== cache.raw) {
    let ids: string[] = [];
    try {
      const parsed = JSON.parse(raw ?? "[]");
      if (Array.isArray(parsed)) ids = parsed.filter((x) => typeof x === "string").slice(0, COMPARE_MAX);
    } catch {
      /* ignore bad data */
    }
    cache = { raw, ids };
  }
  return cache.ids;
}

function write(ids: string[]) {
  const raw = JSON.stringify(ids);
  try {
    sessionStorage.setItem(KEY, raw);
  } catch {
    /* storage blocked: keep it in memory for this page */
  }
  cache = { raw, ids };
  listeners.forEach((l) => l());
}

const EMPTY: string[] = [];

export function useCompare() {
  const ids = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => EMPTY,
  );
  return {
    ids,
    /** Adds or removes a deal; a fifth pick replaces the oldest (limit 4). */
    toggle: (id: string) => write(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(-COMPARE_MAX)),
    /** Adds a deal if it isn't picked yet (limit 4: the oldest pick drops off). */
    add: (id: string) => {
      if (!ids.includes(id)) write([...ids, id].slice(-COMPARE_MAX));
    },
    remove: (id: string) => write(ids.filter((x) => x !== id)),
    clear: () => write([]),
  };
}

/** Height of the dock, also reserved under the results so it never covers a card. */
const DOCK = "h-[60px]";

export function CompareDock({ lookup, mandate }: { lookup: Map<string, Property>; mandate?: Mandate }) {
  const { ids, remove, clear } = useCompare();
  const [open, setOpen] = useState(false);
  const picked = ids.map((id) => lookup.get(id)).filter((p): p is Property => !!p);
  const visible = picked.length > 0;
  // Tell sticky elements (the filter column) how much room the dock takes.
  useEffect(() => {
    if (!visible) return;
    const root = document.documentElement;
    root.style.setProperty("--kf-dock", "60px");
    return () => {
      root.style.removeProperty("--kf-dock");
    };
  }, [visible]);
  if (!visible) return null;

  const removeOne = (id: string) => {
    remove(id);
    if (picked.length - 1 < 2) setOpen(false);
  };

  return (
    <>
      {/* Reserves the dock's height (plus the phone's safe area) at the end of the page. */}
      <div aria-hidden className={`${DOCK} pb-[env(safe-area-inset-bottom)]`} />
      <div
        role="region"
        aria-label="Comparison selection"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#dce1db] bg-white/97 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_#1929250d] backdrop-blur"
      >
        <div className={`mx-auto flex ${DOCK} w-full max-w-[1500px] items-center gap-3 px-[4%]`}>
          <span className="hidden shrink-0 text-[13px] text-muted-foreground sm:inline" aria-live="polite">
            Compare {picked.length}/{COMPARE_MAX}
          </span>
          <ul className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
            {picked.map((p) => (
              <li
                key={p.id}
                className="flex shrink-0 items-center gap-2 rounded-[5px] border border-[#e3e5df] bg-[#faf9f6] py-1 pl-1 pr-1.5"
              >
                <span className="relative block h-[30px] w-10 overflow-hidden rounded-[3px] bg-warm">
                  {p.images[0] && <Image src={p.images[0]} alt="" fill sizes="40px" className="object-cover" />}
                </span>
                <span className="hidden max-w-[150px] truncate text-[13px] text-ink md:inline">{p.name}</span>
                <button
                  type="button"
                  onClick={() => removeOne(p.id)}
                  aria-label={`Remove ${p.name} from comparison`}
                  className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-white hover:text-crimson focus-visible:outline-2 focus-visible:outline-crimson"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={clear}
            className="shrink-0 text-[13px] text-muted-foreground underline-offset-4 hover:text-crimson hover:underline"
          >
            Clear
          </button>
          <button
            type="button"
            disabled={picked.length < 2}
            onClick={() => setOpen(true)}
            className="h-[38px] shrink-0 rounded-[5px] bg-[#103b2e] px-3.5 text-[13.5px] font-medium text-white transition-colors hover:bg-[#0b2b21] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson disabled:cursor-not-allowed disabled:bg-[#e7ebe7] disabled:text-muted-foreground"
          >
            {picked.length < 2 ? "Select one more" : "Compare investments"}
          </button>
        </div>
      </div>

      <Dialog open={open && picked.length >= 2} onOpenChange={setOpen}>
        <CompareDialog picked={picked} mandate={mandate} onRemove={removeOne} onClear={() => (clear(), setOpen(false))} />
      </Dialog>
    </>
  );
}

function CompareDialog({
  picked,
  mandate,
  onRemove,
  onClear,
}: {
  picked: Property[];
  mandate?: Mandate;
  onRemove: (id: string) => void;
  onClear: () => void;
}) {
  const rows = compareRows(mandate);
  return (
    <DialogContent className="flex max-h-[85dvh] w-[min(1120px,94vw)] max-w-none flex-col gap-0 overflow-hidden rounded-lg p-0 sm:max-w-none">
      <div className="flex items-start justify-between gap-4 border-b border-[#e4e1da] px-6 pb-4 pt-5 pr-14">
        <div>
          <DialogTitle className="font-heading text-[26px] font-normal leading-tight text-ink">Compare investments</DialogTitle>
          <DialogDescription className="mt-1 text-[13px] text-muted-foreground">
            Figures as published. Where a number was not published it says &ldquo;Not stated&rdquo;.
          </DialogDescription>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[640px] table-fixed text-left text-[13.5px]">
          <colgroup>
            <col className="w-[130px] sm:w-[150px]" />
            {picked.map((p) => (
              <col key={p.id} />
            ))}
          </colgroup>
          <thead>
            <tr className="align-top">
              <th scope="col" className="sticky left-0 z-[1] bg-white p-4">
                <span className="sr-only">Property</span>
              </th>
              {picked.map((p) => (
                <th key={p.id} scope="col" className="border-l border-[#e4e1da] p-4 font-normal">
                  <span className="relative block h-[90px] overflow-hidden rounded-[4px] bg-warm">
                    {p.images[0] && <Image src={p.images[0]} alt="" fill sizes="260px" className="object-cover" />}
                  </span>
                  <span className="mt-2.5 flex items-start justify-between gap-2">
                    <Link href={`/property/${p.id}`} className="font-heading text-[17px] leading-snug text-ink hover:text-crimson">
                      {p.name}
                    </Link>
                    <button
                      type="button"
                      onClick={() => onRemove(p.id)}
                      aria-label={`Remove ${p.name} from comparison`}
                      className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-warm-2 hover:text-crimson focus-visible:outline-2 focus-visible:outline-crimson"
                    >
                      <X className="size-3.5" />
                    </button>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-[#e4e1da] align-top">
                <th
                  scope="row"
                  className="sticky left-0 z-[1] bg-[#faf9f6] px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
                >
                  {r.label}
                </th>
                {picked.map((p) => (
                  <td key={p.id} className="border-l border-[#e4e1da] px-4 py-3 text-ink">
                    {r.value(p)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e4e1da] px-6 py-3.5">
        <button type="button" onClick={onClear} className="text-[13px] text-muted-foreground underline-offset-4 hover:text-crimson hover:underline">
          Clear comparison
        </button>
        <DialogClose asChild>
          <button
            type="button"
            className="h-[38px] rounded-[5px] border border-[#c9cfc9] bg-white px-3.5 text-[13.5px] text-ink hover:border-ink"
          >
            Change selection
          </button>
        </DialogClose>
      </div>
    </DialogContent>
  );
}
