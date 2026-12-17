import { ArrowUpRight, FileText } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { PageBar } from "@/components/page-bar";
import { PageIntro } from "@/components/page-intro";
import { requireUser } from "@/lib/auth";
import { getProperties } from "@/lib/properties";
import { homeFor } from "@/lib/roles";
import { findUserById } from "@/lib/users";

export const metadata: Metadata = { title: "Research | Knight Frank" };

// Research hub. For the prototype it names the one real source the portal uses
// (the Knight Frank tracker) and shows what would come next. No made-up reports.
export default async function ResearchPage() {
  const user = await requireUser();
  const advisor = user.advisorId ? findUserById(user.advisorId) : null;
  const tracker = (await getProperties()).filter((p) => !p.isSample && p.status !== "archived").length;

  const next = [
    {
      title: "Market outlooks by region",
      text: "Knight Frank research (e.g. Active Capital, The Wealth Report) linked to each region and asset class.",
    },
    {
      title: "Yield and pricing benchmarks",
      text: "Prime yields by sector, so each deal's yield can be read against its market.",
    },
    {
      title: "Ask the research",
      text: "The AI assistant answering from Knight Frank reports, citing the page it used.",
    },
  ];

  return (
    <>
      <AppHeader user={user} />
      <PageBar crumbs={[{ href: homeFor(user.role), label: "Overview" }, { label: "Research" }]} />
      <main className="flex-1 bg-white">
        <div className="mx-auto max-w-[1440px] px-5 py-12 md:px-8 xl:px-12">
          <PageIntro eyebrow="Insight" title="Research">
            The data behind this portal, and where Knight Frank&rsquo;s research would plug in.
          </PageIntro>

          <section className="mt-12 grid overflow-hidden rounded-panel border border-line md:grid-cols-[320px_minmax(0,1fr)]">
            <div className="relative h-56 bg-warm md:h-auto">
              <Image src="/images/kf/p06-1.jpg" alt="EQ, Bristol, one of the tracker's listings" fill sizes="320px" className="object-cover" />
            </div>
            <div className="p-6 md:p-8">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Source in use</p>
              <h2 className="mt-2 text-2xl text-ink">Knight Frank Private Office, Commercial Opportunity Tracker</h2>
              <p className="mt-1 text-sm text-muted-foreground">October 2024 · UK · 23 pages</p>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-foreground/85">
                Every UK listing in the portal ({tracker} live) comes from this tracker. Figures are shown as
                published; anything not published is marked &ldquo;Not stated&rdquo;, and yields we calculated
                from rent and price are labelled as gross. Listings in other regions are fictional sample data.
              </p>
              <div className="mt-5 flex flex-wrap gap-4 text-sm">
                <Link href="/portal?region=uk" className="inline-flex items-center gap-1 text-crimson underline-offset-4 hover:underline">
                  Browse the UK listings <ArrowUpRight className="size-3.5" />
                </Link>
              </div>
            </div>
          </section>

          <section className="mt-14">
            <h2 className="text-2xl text-ink">Coming next</h2>
            <ul className="mt-5 grid gap-4 md:grid-cols-3">
              {next.map((n) => (
                <li key={n.title} className="rounded-panel border border-dashed border-border p-5">
                  <FileText className="size-5 text-muted-foreground" />
                  <h3 className="mt-3 font-sans text-sm font-semibold text-ink">{n.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{n.text}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
      <AppFooter advisorName={advisor?.name} />
    </>
  );
}
