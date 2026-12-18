"use client";

import { Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { ACCESS, FILTER_CURRENCIES, type Filters, type facetCounts } from "@/lib/filters";
import {
  ASSET_CLASSES,
  REGIONS,
  type AssetClassId,
  type RegionId,
} from "@/lib/taxonomy";
import type { Currency, Mandate } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CLEARED, type UpdateFilters } from "./use-filters";

type Facets = ReturnType<typeof facetCounts>;

/**
 * The portal's filter panel: region and asset class switchers with live counts,
 * then country, price, yield, tenure, income and size. Every change is written
 * to the page address straight away, so results update instantly.
 */
export function FilterPanel({
  filters: f,
  update,
  facets,
  mandate,
  investor,
  activeCount,
}: {
  filters: Filters;
  update: UpdateFilters;
  facets: Facets;
  mandate?: Mandate;
  /** Only investors sign NDAs; staff already see every deal. */
  investor: boolean;
  activeCount: number;
}) {
  const regionTotal = Object.values(facets.regions).reduce((a, b) => a + b, 0);
  const assetTotal = Object.values(facets.assets).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-4 accent-[#103b2e] [&>section+section]:border-t [&>section+section]:border-[#e4e1da] [&>section+section]:pt-4">
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-lg text-[#17382e]">Filters</h2>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={() => update(CLEARED)}
            className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-crimson hover:underline"
          >
            Clear all
          </button>
        )}
      </div>

      <TextInput value={f.q} onCommit={(q) => update({ q }, "replace")} />

      <Section title="Region">
        <OptionList<RegionId>
          allLabel="All regions"
          allCount={regionTotal}
          options={REGIONS.map((r) => ({
            id: r.id,
            label: r.label,
            count: facets.regions[r.id] ?? 0,
            mandate: mandate?.regions.includes(r.id),
          }))}
          selected={f.regions}
          // Switching region clears the country, which belongs to the old region.
          onSelect={(regions) => update({ regions, countries: [] })}
        />
      </Section>

      <Section title="Asset class">
        <OptionList<AssetClassId>
          allLabel="All asset classes"
          allCount={assetTotal}
          options={ASSET_CLASSES.map((a) => ({
            id: a.id,
            label: a.short,
            title: a.label,
            count: facets.assets[a.id] ?? 0,
            mandate: mandate?.assetClasses.includes(a.id),
          }))}
          selected={f.assets}
          onSelect={(assets) => update({ assets })}
        />
      </Section>

      {facets.countries.length > 0 && (
        <Section title="Country">
          <select
            aria-label="Country"
            value={f.countries.length === 1 ? f.countries[0] : f.countries.length ? "multiple" : ""}
            onChange={(e) => update({ countries: e.target.value ? [e.target.value] : [] })}
            className={SELECT}
          >
            <option value="">All countries</option>
            {f.countries.length > 1 && (
              <option value="multiple" disabled>
                {f.countries.length} countries selected
              </option>
            )}
            {facets.countries.map(([country, n]) => (
              <option key={country} value={country}>
                {country} ({n})
              </option>
            ))}
          </select>
        </Section>
      )}

      <Section
        title="Asking price"
        aside={
          <select
            aria-label="Currency for price and income filters"
            value={f.ccy}
            onChange={(e) => update({ ccy: e.target.value as Currency }, "replace")}
            className="rounded border-0 bg-transparent py-0 pr-1 text-xs font-medium text-ink focus-visible:outline-2 focus-visible:outline-ink"
          >
            {FILTER_CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        }
      >
        <div className="grid grid-cols-2 gap-2">
          <NumberInput
            label="Minimum price"
            placeholder="Min"
            suffix="m"
            value={f.minPrice}
            onCommit={(minPrice) => update({ minPrice }, "replace")}
          />
          <NumberInput
            label="Maximum price"
            placeholder="Max"
            suffix="m"
            value={f.maxPrice}
            onCommit={(maxPrice) => update({ maxPrice }, "replace")}
          />
        </div>
      </Section>

      <Section title="Net initial yield">
        <div className="grid grid-cols-2 gap-2">
          <NumberInput
            label="Minimum yield"
            placeholder="Min"
            suffix="%"
            step={0.25}
            value={f.minYield}
            onCommit={(minYield) => update({ minYield }, "replace")}
          />
          <NumberInput
            label="Maximum yield"
            placeholder="Max"
            suffix="%"
            step={0.25}
            value={f.maxYield}
            onCommit={(maxYield) => update({ maxYield }, "replace")}
          />
        </div>
      </Section>

      <Section title="Tenure">
        <div className="grid grid-cols-3 rounded-[5px] border border-[#d4dbd5] bg-white p-0.5 text-xs">
          {([undefined, "freehold", "leasehold"] as const).map((t) => (
            <button
              key={t ?? "any"}
              type="button"
              aria-pressed={f.tenure === t}
              onClick={() => update({ tenure: t })}
              className={cn(
                "rounded px-2 py-1.5 font-medium capitalize transition-colors",
                f.tenure === t
                  ? "bg-crimson text-white"
                  : "text-muted-foreground hover:text-ink",
              )}
            >
              {t ?? "Any"}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Confidentiality">
        <div className="grid grid-cols-2 gap-0.5 rounded-[5px] border border-[#d4dbd5] bg-white p-0.5 text-xs">
          {[{ id: undefined, label: "Any" }, ...ACCESS.filter((a) => investor || a.id !== "signed")].map((a) => (
            <button
              key={a.id ?? "any"}
              type="button"
              aria-pressed={f.access === a.id}
              onClick={() => update({ access: a.id })}
              className={cn(
                "rounded px-1 py-1.5 font-medium whitespace-nowrap transition-colors",
                f.access === a.id ? "bg-crimson text-white" : "text-muted-foreground hover:text-ink",
              )}
            >
              {a.label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="More">
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="text-xs text-muted-foreground">Min. net income</span>
            <NumberInput
              label="Minimum net income"
              placeholder={f.ccy}
              suffix="m"
              value={f.minIncome}
              onCommit={(minIncome) => update({ minIncome }, "replace")}
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted-foreground">Min. size</span>
            <NumberInput
              label="Minimum size in square metres"
              placeholder="Any"
              suffix="m²"
              step={1000}
              value={f.minSize}
              onCommit={(minSize) => update({ minSize }, "replace")}
            />
          </label>
        </div>
      </Section>
    </div>
  );
}

const SELECT =
  "h-9 w-full rounded-[5px] border border-[#d4dbd5] bg-white px-2.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink";

function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="font-heading text-[15px] leading-[1.35] text-[#17382e]">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/**
 * A one-click switcher (regions, asset classes). Clicking an option shows only
 * that option; clicking it again goes back to "All". Several can be active at
 * once when set by a link or the AI assistant (e.g. "Asia and Australia").
 */
function OptionList<T extends string>({
  allLabel,
  allCount,
  options,
  selected,
  onSelect,
}: {
  allLabel: string;
  allCount: number;
  options: { id: T; label: string; title?: string; count: number; mandate?: boolean }[];
  selected: T[];
  onSelect: (ids: T[]) => void;
}) {
  const row =
    "flex w-full items-center gap-2.5 rounded-[3px] px-2.5 py-1.5 text-left text-[13px] transition-colors";
  return (
    <ul className="-mx-2.5 space-y-0.5">
      <li>
        <button
          type="button"
          aria-pressed={selected.length === 0}
          onClick={() => onSelect([])}
          className={cn(row, selected.length === 0 ? ACTIVE : IDLE)}
        >
          <span className="flex-1">{allLabel}</span>
          <Count n={allCount} />
        </button>
      </li>
      {options.map((o) => {
        const active = selected.includes(o.id);
        return (
          <li key={o.id}>
            <button
              type="button"
              aria-pressed={active}
              title={o.title}
              onClick={() => onSelect(active && selected.length === 1 ? [] : [o.id])}
              className={cn(row, active ? ACTIVE : IDLE, !active && o.count === 0 && "opacity-45")}
            >
              <span className="flex-1">{o.label}</span>
              {o.mandate && (
                <span
                  className="size-1.5 rounded-full bg-[#103b2e]"
                  title="In your mandate"
                  aria-label="In your mandate"
                />
              )}
              <Count n={o.count} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// Active rows: a slightly deeper ivory with a thin Knight Frank red rule.
const ACTIVE = "bg-[#efeee9] font-medium text-ink shadow-[inset_2px_0_0_var(--crimson)]";
const IDLE = "text-foreground/80 hover:bg-[#f2f1ec] hover:text-ink";

function Count({ n }: { n: number }) {
  return <span className="ml-auto min-w-5 text-right text-xs tabular-nums opacity-70">{n}</span>;
}

/** Commit typed text after a short pause, so results follow as you type. */
function useDebouncedCommit<T>(value: T, parse: (s: string) => T | null, onCommit: (v: T) => void) {
  const toText = (v: T) => (v == null ? "" : String(v));
  const [text, setText] = useState(toText(value));
  // When the filter changes elsewhere (a chip removed, "Clear all"), show the new value.
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setText(toText(value));
  }
  useEffect(() => {
    const parsed = parse(text);
    if (parsed === null || parsed === value) return;
    const timer = setTimeout(() => onCommit(parsed), 350);
    return () => clearTimeout(timer);
  }, [text, value, parse, onCommit]);
  return [text, setText] as const;
}

const parseText = (s: string) => s.trim();

function TextInput({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [text, setText] = useDebouncedCommit(value, parseText, onCommit);
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        aria-label="Search opportunities"
        placeholder="Name, city, country or type"
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="h-9 w-full rounded-[5px] border border-[#d4dbd5] bg-white pl-8 pr-8 text-sm placeholder:text-muted-foreground/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink [&::-webkit-search-cancel-button]:hidden"
      />
      {text && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => setText("")}
          className="absolute right-1.5 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:text-ink"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

/** "" → no filter; a non-negative number → that number; anything else → ignore. */
const parseNumber = (s: string): number | undefined | null => {
  if (s.trim() === "") return undefined;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

function NumberInput({
  label,
  placeholder,
  suffix,
  step,
  value,
  onCommit,
}: {
  label: string;
  placeholder: string;
  suffix: string;
  step?: number;
  value: number | undefined;
  onCommit: (v: number | undefined) => void;
}) {
  const [text, setText] = useDebouncedCommit<number | undefined>(value, parseNumber, onCommit);
  return (
    <div className="relative">
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step={step ?? "any"}
        aria-label={label}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="h-9 w-full rounded-[5px] border border-[#d4dbd5] bg-white pl-2.5 pr-8 text-sm tabular-nums placeholder:text-muted-foreground/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
        {suffix}
      </span>
    </div>
  );
}
