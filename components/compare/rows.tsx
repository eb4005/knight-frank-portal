import { placeName } from "@/components/property-card";
import { formatIncome, formatPrice, formatSize, formatYieldOf, priceLabel } from "@/lib/format";
import { fitsMandate } from "@/lib/recommend";
import { assetClassLabel, regionLabel } from "@/lib/taxonomy";
import type { Mandate, Property } from "@/lib/types";

export type CompareRow = { label: string; value: (p: Property) => React.ReactNode };

/**
 * The comparison rows, shared by the Compare page and the Opportunities
 * comparison dialog, so both show the same fields and formatting.
 */
export function compareRows(m?: Mandate | null): CompareRow[] {
  return [
    { label: "Location", value: (p) => `${placeName(p)} · ${regionLabel(p.region)}` },
    { label: "Asset class", value: (p) => `${assetClassLabel(p.assetClass, true)} · ${p.subType}` },
    { label: "Price", value: (p) => <Figure label={priceLabel(p)} value={formatPrice(p)} /> },
    {
      label: "Yield",
      value: (p) => (
        <Figure
          label={p.yield == null ? "" : p.yieldCalculated ? "Gross yield (calculated)" : "Net initial yield"}
          value={formatYieldOf(p)}
        />
      ),
    },
    { label: "Income", value: (p) => formatIncome(p) },
    { label: "Size", value: (p) => formatSize(p) ?? "Not stated" },
    {
      label: "Tenure",
      value: (p) =>
        p.tenure === "freehold"
          ? "Freehold"
          : `Leasehold${p.leaseYearsRemaining ? ` · ${p.leaseYearsRemaining} yrs left` : ""}`,
    },
    { label: "WAULT", value: (p) => (p.wault ? `${p.wault} years` : "Not stated") },
    ...(m ? [{ label: "Your mandate", value: (p: Property) => (fitsMandate(p, m) ? "Fits" : "Partial fit") }] : []),
    { label: "Source", value: (p) => (p.isSample ? "Illustrative listing" : "KF Private Office tracker, Oct 2024") },
  ];
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <>
      <span className="block font-heading text-xl text-ink">{value}</span>
      {label && <span className="block text-xs text-muted-foreground">{label}</span>}
    </>
  );
}
