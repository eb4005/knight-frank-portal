import { assetClassLabel, regionLabel } from "@/lib/taxonomy";
import type { Mandate } from "@/lib/types";
import { cn } from "@/lib/utils";

/** An investor's mandate as labelled rows (client profile, My profile, admin drawers). */
export function MandateSummary({ m, className = "rounded-[8px] border border-line bg-white" }: { m: Mandate; className?: string }) {
  const size =
    m.dealSizeMin != null || m.dealSizeMax != null
      ? `${m.currency} ${m.dealSizeMin ?? 0}–${m.dealSizeMax ?? "any"}m`
      : "Any size";
  const rows: [string, string][] = [
    ["Regions", m.regions.map(regionLabel).join(", ") || "Any"],
    ["Asset classes", m.assetClasses.map((a) => assetClassLabel(a, true)).join(", ") || "Any"],
    ["Deal size", size],
    ["Target yield", m.minYield != null ? `${m.minYield}% or more` : "Not set"],
    ["Tenure", m.freeholdOnly ? "Freehold only" : "Freehold or leasehold"],
    ...(m.strategy ? [["Strategy", m.strategy] as [string, string]] : []),
  ];
  return (
    <dl data-mandate className={cn("divide-y divide-line text-sm", className)}>
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 px-5 py-3">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="text-right text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
