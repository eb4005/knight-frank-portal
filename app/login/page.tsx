import type { Metadata } from "next";
import Image from "next/image";
import { ProductMark } from "@/components/app-header";
import { getProperties } from "@/lib/properties";
import { ASSET_CLASSES, REGIONS } from "@/lib/taxonomy";
import { listDemoAccounts } from "@/lib/users";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in | Knight Frank Capital Access" };

// Sign-in: a full-screen property photo with a slow zoom, the pitch and three
// live figures on the left, and a floating sign-in panel on the right.
export default async function LoginPage() {
  const stats = [
    { value: (await getProperties()).length, label: "Live opportunities" },
    { value: REGIONS.length, label: "Global regions" },
    { value: ASSET_CLASSES.length, label: "Asset classes" },
  ];

  return (
    <main className="relative flex min-h-svh flex-1 flex-col overflow-hidden bg-ink text-white">
      {/* Background photo: City of London skyline (CC0, Wikimedia Commons), 2400px so it stays sharp full-screen */}
      <div aria-hidden className="kf-slow-zoom absolute inset-0">
        <Image src="/images/backgrounds/city-of-london.jpg" alt="" fill priority sizes="(max-width: 1024px) 1920px, 100vw" className="object-cover object-[70%_center]" />
      </div>
      <div
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(90deg,rgba(20,22,20,0.88)_0%,rgba(20,22,20,0.6)_42%,rgba(20,22,20,0.25)_100%)]"
      />

      <div className="relative flex items-center justify-between px-6 pt-6 md:px-14 md:pt-8">
        <ProductMark onDark />
        <span className="hidden text-[13px] text-white/75 sm:inline">Need help? Contact your advisor</span>
      </div>

      <div className="relative mx-auto grid w-full max-w-[1440px] flex-1 items-center gap-10 px-6 py-10 md:px-14 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-16">
        <div className="max-w-[620px] self-end lg:pb-4">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-white/70">
            Private investor portal · By invitation
          </p>
          <h1 className="mt-4 text-4xl leading-[1.04] md:text-[56px]">
            Commercial real estate opportunities, privately curated.
          </h1>
          <p className="mt-5 max-w-[480px] text-base leading-relaxed text-white/80">
            Institutional-grade investments across eight global regions, matched to your mandate
            and released under NDA.
          </p>
          <dl className="mt-8 hidden border-t border-white/25 sm:flex">
            {stats.map((s) => (
              <div key={s.label} className="mr-9 border-r border-white/20 pr-9 pt-5 last:border-0">
                <dt className="sr-only">{s.label}</dt>
                <dd className="font-heading text-[34px] leading-none tabular-nums">{s.value}</dd>
                <dd className="mt-2 text-xs text-white/70">{s.label}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="w-full rounded-panel bg-white p-8 text-ink shadow-[0_30px_80px_rgba(0,0,0,0.35)] animate-in fade-in slide-in-from-bottom-2 duration-500 motion-reduce:animate-none sm:px-10 sm:py-9">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Welcome back</p>
          <h2 className="mt-1.5 text-[32px] leading-tight">Sign in</h2>
          <p className="mb-7 mt-1 text-sm text-muted-foreground">
            Your mandate, shortlist and advisor in one place.
          </p>
          <LoginForm demoAccounts={listDemoAccounts()} />
        </div>
      </div>

      <div className="relative flex flex-col gap-1 px-6 pb-5 text-[11px] text-white/60 md:flex-row md:justify-between md:px-14">
        <span>Prototype built for Knight Frank technical assessment · Sample data</span>
        <span>Image: City of London skyline · FHL2, Wikimedia Commons (CC0)</span>
      </div>
    </main>
  );
}
