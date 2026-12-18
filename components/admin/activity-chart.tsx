"use client";

import Link from "next/link";
import { useState } from "react";
import type { Activity, Bar } from "@/lib/admin/overview";
import type { Metric, RangeDays } from "@/lib/staff-data";
import { cn } from "@/lib/utils";

const METRICS: { id: Metric; label: string; time: string; person: string; statusNow?: boolean }[] = [
  { id: "views", label: "Views", time: "property views", person: "Property views" },
  { id: "saved", label: "Saved", time: "additions to favourites", person: "Favourites held now", statusNow: true },
  { id: "ndas", label: "NDAs", time: "NDAs signed", person: "NDAs signed" },
  { id: "enquiries", label: "Enquiries", time: "enquiries sent", person: "Enquiries open now", statusNow: true },
];
const RANGES: RangeDays[] = [7, 30, 90];
type View = "time" | "investor";

const SELECT = "h-10 rounded-[5px] border border-line bg-white px-3 text-[14px] text-ink outline-none transition-colors hover:border-ink/40 focus-visible:border-ink";

/** Investor activity over time or by investor. The numbers are worked out on the server. */
export function ActivityChart({ data, initialMetric, initialRange }: { data: Activity; initialMetric: Metric; initialRange: RangeDays }) {
  const [metric, setMetric] = useState(initialMetric);
  const [range, setRange] = useState(initialRange);
  const [view, setView] = useState<View>("time");
  const def = METRICS.find((m) => m.id === metric)!;
  const bars = data.overTime[metric][range];
  const total = bars.reduce((s, b) => s + (b.value ?? 0), 0);
  const segment = (on: boolean) =>
    cn("h-8 whitespace-nowrap rounded-[4px] px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-crimson", on ? "bg-ink text-white" : "text-ink hover:bg-white");

  return (
    <section data-admin-activity aria-labelledby="admin-activity" className="flex flex-col rounded-[6px] border border-line bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="admin-activity" className="text-[24px] text-ink">
          Investor activity
        </h2>
        <div className="flex gap-2">
          <select aria-label="Measure" value={metric} onChange={(e) => setMetric(e.target.value as Metric)} className={SELECT}>
            {METRICS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <select aria-label="Show activity" value={view} onChange={(e) => setView(e.target.value as View)} className={SELECT}>
            <option value="time">Over time</option>
            <option value="investor">By investor</option>
          </select>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-[14px] text-muted-foreground">
          {view === "time" ? (
            data.since ? (
              <>
                <span className="text-ink">{total}</span> {def.time} · last {range} days
              </>
            ) : (
              "No activity recorded"
            )
          ) : (
            `${def.person}${def.statusNow ? "" : ` · last ${range} days`}`
          )}
        </p>
        <div role="group" aria-label="Period" className="inline-flex rounded-[5px] bg-[#f1efe9] p-1">
          {RANGES.map((r) => (
            <button key={r} type="button" aria-pressed={r === range} onClick={() => setRange(r)} className={segment(r === range)}>
              {r} days
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 flex-1">
        {view === "time" ? <TimeBars key={`${metric}-${range}`} bars={bars} unit={def.time} weekly={range === 90} /> : <PeopleBars data={data} metric={metric} range={range} unit={def.person} />}
      </div>

      <p className="mt-4 border-t border-line pt-3 text-[12.5px] leading-relaxed text-muted-foreground">
        {data.since
          ? `Recorded on this browser since ${data.since}. Earlier days are marked as having no records, which is not the same as no activity.`
          : "Nothing has been recorded on this browser yet, so there is nothing to chart. This is missing data, not zero activity."}
      </p>
    </section>
  );
}

function TimeBars({ bars, unit, weekly }: { bars: Bar[]; unit: string; weekly: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...bars.map((b) => b.value ?? 0));
  const top = Math.max(1, max);
  const every = bars.length > 14 ? 5 : bars.length > 7 ? 3 : 1; // date labels that fit on a phone
  const say = (b: Bar) => `${weekly ? "Week of " : ""}${b.title}: ${b.value == null ? "no records" : `${b.value} ${unit}`}`;
  return (
    <div>
      <p aria-hidden data-chart-readout className="h-5 text-[13px] text-ink">
        {active == null ? <span className="text-muted-foreground">Point at a bar for its exact figure</span> : say(bars[active])}
      </p>
      <div className="relative mt-5 h-[190px]">
        {/* Grid: the top value and the baseline. */}
        <div aria-hidden className="absolute inset-x-0 top-0 border-t border-dashed border-line">
          <span className="absolute -top-5 right-0 text-[12px] text-muted-foreground">{max > 0 ? max : ""}</span>
        </div>
        <ol className={cn("flex h-full items-end border-b border-[#cfcfc8]", bars.length > 14 ? "gap-0.5" : "gap-1.5 sm:gap-3")} onMouseLeave={() => setActive(null)}>
          {bars.map((b, i) => (
            <li
              key={i}
              tabIndex={0}
              aria-label={say(b)}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              className="relative flex h-full flex-1 items-end justify-center outline-none focus-visible:bg-[#f1efe9]"
            >
              {b.value == null ? (
                <span className="h-full w-full max-w-[56px] bg-[repeating-linear-gradient(135deg,#efefeb_0_2px,transparent_2px_7px)]" />
              ) : (
                <span
                  className={cn(
                    "w-full max-w-[56px] origin-bottom rounded-t-[4px] transition-colors duration-200 motion-safe:animate-[kf-grow_280ms_ease-out]",
                    active === i ? "bg-crimson" : "bg-[#355a4f]",
                  )}
                  style={{ height: `${(b.value / top) * 100}%` }}
                />
              )}
            </li>
          ))}
        </ol>
      </div>
      <div aria-hidden className={cn("mt-2 flex text-[11.5px] text-muted-foreground", bars.length > 14 ? "gap-0.5" : "gap-1.5 sm:gap-3")}>
        {bars.map((b, i) => (
          <span key={i} className="relative h-4 flex-1">
            {(bars.length - 1 - i) % every === 0 && <span className={cn("absolute whitespace-nowrap", i === bars.length - 1 && bars.length > 7 ? "right-0" : "left-1/2 -translate-x-1/2")}>{b.label}</span>}
          </span>
        ))}
      </div>
      {bars.some((b) => b.value == null) && (
        <p className="mt-3 flex items-center gap-2 text-[12.5px] text-muted-foreground">
          <span aria-hidden className="h-3 w-5 border border-line bg-[repeating-linear-gradient(135deg,#dcdcd6_0_2px,transparent_2px_5px)]" /> No records for these days
        </p>
      )}
    </div>
  );
}

function PeopleBars({ data, metric, range, unit }: { data: Activity; metric: Metric; range: RangeDays; unit: string }) {
  const values = data.byInvestor[metric][range];
  const top = Math.max(1, ...values);
  return (
    <ul data-activity-bars className="space-y-4 py-2">
      {data.people.map((p, i) => (
        <li key={p.id}>
          <Link
            href={`/staff/clients/${p.id}`}
            aria-label={`${p.name}: ${p.recorded ? `${values[i]}, ${unit.toLowerCase()}` : "no records"}. Open profile`}
            className="group grid grid-cols-[minmax(90px,150px)_1fr_32px] items-center gap-4 text-[14px] text-ink"
          >
            <span className="truncate transition-colors group-hover:text-crimson">{p.name}</span>
            <span className="h-4 border-l border-[#cfcfc8]">
              <span className="block h-full rounded-r-[4px] bg-[#355a4f] transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(values[i] / top) * 100}%` }} />
            </span>
            <span className="text-right">{p.recorded ? values[i] : "–"}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
