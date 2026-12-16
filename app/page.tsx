import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { requireUser } from "@/lib/auth";
import { assetClassLabel, REGIONS, regionLabel } from "@/lib/taxonomy";

// Investor landing page. Region cards come first; counts and recommendations
// arrive with the dataset (Phase 2), and the globe is optional (decided later).
export default async function InvestorHome() {
  const user = await requireUser(["investor"]);
  const m = user.mandate;
  const firstName = user.name.split(" ")[0];

  return (
    <>
      <AppHeader user={user} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-12">
        <section className="animate-in fade-in duration-500">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            {user.organisation}
          </p>
          <h1 className="mt-3 text-4xl text-brand-navy md:text-5xl">
            Welcome back, {firstName}.
          </h1>

          {m && (
            <div className="mt-6 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">Your mandate:</span>
              {[
                ...m.regions.map(regionLabel),
                ...m.assetClasses.map((a) => assetClassLabel(a, true)),
                m.dealSizeMin != null &&
                  `${symbol(m.currency)}${m.dealSizeMin}–${m.dealSizeMax}m`,
                m.minYield != null && `Yield ≥ ${m.minYield}%`,
                m.freeholdOnly && "Freehold only",
              ]
                .filter(Boolean)
                .map((chip) => (
                  <span
                    key={String(chip)}
                    className="rounded-full bg-secondary px-3 py-1 text-secondary-foreground"
                  >
                    {chip}
                  </span>
                ))}
            </div>
          )}
        </section>

        <section className="mt-14">
          <h2 className="text-2xl text-brand-navy">Explore by region</h2>
          <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
            {REGIONS.map((r) => {
              const inMandate = m?.regions.includes(r.id);
              return (
                <Link
                  key={r.id}
                  href={`/portal?region=${r.id}`}
                  className="group relative flex h-32 flex-col justify-between rounded-lg border bg-white p-5 transition-all hover:-translate-y-0.5 hover:border-brand-navy/30 hover:shadow-md"
                >
                  <div className="flex items-start justify-between">
                    <span className="font-heading text-xl text-brand-navy">{r.label}</span>
                    <ArrowUpRight className="size-4 text-muted-foreground transition-colors group-hover:text-brand-red" />
                  </div>
                  {inMandate && (
                    <span className="w-fit rounded-full bg-brand-navy px-2 py-0.5 text-[11px] font-medium text-white">
                      In your mandate
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </section>
      </main>
    </>
  );
}

function symbol(currency: string) {
  return currency === "EUR" ? "€" : currency === "GBP" ? "£" : "$";
}
