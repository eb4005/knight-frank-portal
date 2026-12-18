"use client";

import { Check, Download, ExternalLink, Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { useShortlist } from "@/components/property/use-shortlist";
import { SideDrawer } from "@/components/side-drawer";
import { Sheet, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/** One property's documents. Only ever built on the server for deals this investor may see. */
export type DocProperty = {
  id: string;
  name: string;
  place: string;
  image: string;
  /** Price, yield and size, already formatted. */
  figures: [string, string][];
  /** When this investor signed its NDA (ISO); missing for public deals. */
  signedAt?: string;
  signedLabel?: string;
};

const TABS = [
  { id: "all", label: "All" },
  { id: "ndas", label: "Signed NDAs" },
  { id: "ims", label: "Information Memoranda" },
] as const;
export type DocTab = (typeof TABS)[number]["id"];
type Kind = "im" | "nda";

const CONTROL = "h-10 rounded-[5px] border border-line bg-white text-[14px] text-ink outline-none transition-colors hover:border-ink/40 focus-visible:border-ink";
const BUTTON = "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[5px] border border-line bg-white px-4 text-[14px] text-ink transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-crimson";

const fileUrl = (id: string, kind: Kind) => `/property/${id}/${kind}`;
const KIND_LABEL: Record<Kind, string> = { im: "Information Memorandum", nda: "NDA signature record" };

/**
 * The investor's documents, one row per property: NDAs they have signed, and
 * the IMs those unlocked or that belong to saved public deals. Favourites are
 * read from this browser's storage, so locked deals are never in `publicDocs`.
 */
export function DocumentLibrary({
  userId,
  signed,
  publicDocs,
  initialTab,
}: {
  userId: string;
  signed: DocProperty[];
  publicDocs: Record<string, DocProperty>;
  initialTab: DocTab;
}) {
  const { ids } = useShortlist(userId);
  const [tab, setTab] = useState<DocTab>(initialTab);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"latest" | "az">("latest");
  // The drawer keeps its content while it slides out.
  const [open, setOpen] = useState(false);
  const [doc, setDoc] = useState<{ p: DocProperty; kind: Kind } | null>(null);
  const preview = (p: DocProperty, kind: Kind) => {
    setDoc({ p, kind });
    setOpen(true);
  };

  const saved = ids.map((id) => publicDocs[id]).filter(Boolean);
  const inTab = tab === "ndas" ? signed : [...signed, ...saved];
  const q = query.trim().toLowerCase();
  const rows = inTab.filter((p) => `${p.name} ${p.place}`.toLowerCase().includes(q));
  // "Latest signed" is the order they arrive in: signed deals newest first, then favourites.
  if (sort === "az") rows.sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div data-document-library>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div role="group" aria-label="Show" className="flex max-w-full gap-6 overflow-x-auto overflow-y-hidden border-b border-line">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={t.id === tab}
              onClick={() => setTab(t.id)}
              className={cn(
                "whitespace-nowrap border-b-2 pb-3 pt-2 text-[14px] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-crimson",
                t.id === tab ? "border-crimson text-crimson" : "border-transparent text-ink hover:text-crimson",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex w-full gap-3 sm:w-auto">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search by property or city</span>
            <Search aria-hidden className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search property or city"
              className={cn(CONTROL, "w-full pl-9 pr-3 sm:w-[230px]")}
            />
          </label>
          <select aria-label="Sort documents" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className={cn(CONTROL, "px-3")}>
            <option value="latest">Latest signed</option>
            <option value="az">Property A–Z</option>
          </select>
        </div>
      </div>

      <p role="status" className="sr-only">
        {rows.length} {rows.length === 1 ? "property" : "properties"} shown
      </p>

      {rows.length ? (
        <ul className="mt-5 divide-y divide-line rounded-[6px] border border-line bg-white px-4 md:px-7">
          {rows.map((p) => (
            <li
              key={p.id}
              data-doc={p.id}
              className="group grid grid-cols-[84px_minmax(0,1fr)] items-center gap-x-4 gap-y-4 py-5 lg:grid-cols-[96px_minmax(0,1fr)_200px_350px]"
            >
              <Link href={`/property/${p.id}`} tabIndex={-1} aria-hidden className="relative block aspect-[3/2] overflow-hidden rounded-[4px] bg-warm">
                <Image
                  src={p.image}
                  alt=""
                  fill
                  sizes="96px"
                  className="object-cover transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none"
                />
              </Link>
              <div className="min-w-0">
                <h2 className="text-[19px] leading-snug text-ink">
                  <Link href={`/property/${p.id}`} className="transition-colors hover:text-crimson">
                    {p.name}
                  </Link>
                </h2>
                <p className="mt-0.5 text-[13px] text-muted-foreground">{p.place}</p>
              </div>
              <p className="text-[13px] text-muted-foreground max-lg:col-span-2">
                {p.signedAt && tab !== "ims" ? (
                  <>
                    <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#e9f0ec] px-2 py-1 text-[12.5px] text-[#103b2e]">
                      <Check aria-hidden className="size-3.5" /> NDA signed
                    </span>
                    <span className="ml-3 lg:ml-0 lg:mt-1.5 lg:block">{p.signedLabel}</span>
                  </>
                ) : (
                  <>
                    <span className="text-[14px] text-ink">Information Memorandum</span>
                    <span className="ml-3 lg:ml-0 lg:mt-0.5 lg:block">{p.signedAt ? "Unlocked by your NDA" : "From your favourites"}</span>
                  </>
                )}
              </p>
              <div className="flex flex-wrap gap-2 max-lg:col-span-2 lg:justify-end">
                {p.signedAt && tab !== "ims" && <RowActions p={p} kind="nda" label="NDA record" onPreview={preview} />}
                {tab !== "ndas" && <RowActions p={p} kind="im" label="Preview IM" onPreview={preview} />}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState tab={tab} searching={q !== ""} onClear={() => setQuery("")} />
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        {doc && <PreviewDrawer {...doc} onSwitch={(kind) => setDoc({ p: doc.p, kind })} />}
      </Sheet>
    </div>
  );
}

function RowActions({ p, kind, label, onPreview }: { p: DocProperty; kind: Kind; label: string; onPreview: (p: DocProperty, kind: Kind) => void }) {
  return (
    <span className="inline-flex">
      <button type="button" onClick={() => onPreview(p, kind)} aria-label={`${label}: ${p.name}`} className={cn(BUTTON, "rounded-r-none focus-visible:z-10")}>
        {label}
      </button>
      <a
        href={fileUrl(p.id, kind)}
        download
        aria-label={`Download ${KIND_LABEL[kind]} (PDF): ${p.name}`}
        title="Download PDF"
        className={cn(BUTTON, "-ml-px rounded-l-none px-3")}
      >
        <Download aria-hidden className="size-4 text-crimson" />
      </a>
    </span>
  );
}

function EmptyState({ tab, searching, onClear }: { tab: DocTab; searching: boolean; onClear: () => void }) {
  const ndas = tab === "ndas";
  return (
    <div data-doc-empty className="mt-5 rounded-[6px] border border-line bg-white px-6 py-12 text-center">
      <p className="font-heading text-[20px] text-ink">
        {searching ? "No documents match your search" : ndas ? "No NDAs signed yet" : "No documents yet"}
      </p>
      <p className="mx-auto mt-2 max-w-[460px] text-[14px] leading-relaxed text-muted-foreground">
        {searching
          ? "Try another property name or city."
          : ndas
            ? "Off-market deals show a lock. Signing the NDA unlocks the full details and the Information Memorandum, and the record appears here."
            : "Save a deal to your favourites, or sign the NDA on an off-market deal, and its documents appear here."}
      </p>
      {searching ? (
        <button type="button" onClick={onClear} className={cn(BUTTON, "mt-5")}>
          Clear search
        </button>
      ) : (
        <Link href={ndas ? "/portal?access=nda" : "/portal"} className={cn(BUTTON, "mt-5")}>
          {ndas ? "See off-market opportunities" : "Browse opportunities"}
        </Link>
      )}
    </div>
  );
}

function PreviewDrawer({ p, kind, onSwitch }: { p: DocProperty; kind: Kind; onSwitch: (kind: Kind) => void }) {
  const other: Kind = kind === "im" ? "nda" : "im";
  return (
    <SideDrawer data-doc-preview={kind}>
      <div className="border-b border-line bg-white px-6 py-5">
        <SheetTitle className="pr-8 text-[22px] font-normal">{KIND_LABEL[kind]}</SheetTitle>
        <SheetDescription className="mt-0.5 text-[13px]">{p.name}</SheetDescription>
      </div>
      <div className="flex-1 p-6">
        {/* The first page in outline, from the same details the PDF is made from. */}
        <div className="rounded-[4px] border border-line bg-white p-6">
          <div className="flex items-center justify-between border-b border-line pb-4">
            <Logo className="h-8" />
            <span className="font-heading text-[14px] text-ink">Capital Access</span>
          </div>
          <p className="mt-5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
            {kind === "im" ? p.place : "Non-disclosure agreement"}
          </p>
          <p className="mt-1.5 font-heading text-[24px] leading-tight text-ink">{kind === "im" ? p.name : "NDA signature record"}</p>
          {kind === "im" ? (
            <>
              <div className="relative mt-4 aspect-[16/9] overflow-hidden rounded-[3px] bg-warm">
                <Image src={p.image} alt={p.name} fill sizes="440px" className="object-cover" />
              </div>
              <dl className="mt-5 grid grid-cols-3 gap-4">
                {p.figures.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-[12px] text-muted-foreground">{label}</dt>
                    <dd className="mt-1 font-heading text-[16px] leading-snug text-[#103b2e]">{value}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <dl className="mt-4 divide-y divide-line text-[14px]">
              {[
                ["Opportunity", p.name],
                ["Location", p.place],
                ["Signed on", p.signedLabel ?? ""],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-6 py-3">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        <p className="mt-3 text-[12.5px] leading-relaxed text-muted-foreground">
          {kind === "im"
            ? "A summary of the first page. The PDF has the full memorandum."
            : "The PDF shows who signed, when, and the terms accepted. It is separate from the property’s Information Memorandum."}
        </p>
        {p.signedAt && (
          <button type="button" onClick={() => onSwitch(other)} className="mt-4 border-b border-crimson pb-0.5 text-[14px] text-ink hover:text-crimson">
            {other === "nda" ? "View NDA record" : "View Information Memorandum"} →
          </button>
        )}
      </div>
      <div className="sticky bottom-0 flex gap-3 border-t border-line bg-white px-6 py-4">
        <a href={`${fileUrl(p.id, kind)}?view`} target="_blank" rel="noreferrer" className={cn(BUTTON, "flex-1")}>
          <ExternalLink aria-hidden className="size-4" /> Open<span className="sr-only"> PDF in a new tab</span>
        </a>
        <a
          href={fileUrl(p.id, kind)}
          download
          className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-[5px] bg-crimson px-4 text-[14px] font-medium text-white transition-colors hover:bg-crimson-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson"
        >
          <Download aria-hidden className="size-4" /> Download PDF
        </a>
      </div>
    </SideDrawer>
  );
}
