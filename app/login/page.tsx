import type { Metadata } from "next";
import { Wordmark } from "@/components/brand/wordmark";
import { listDemoAccounts } from "@/lib/users";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in | Knight Frank Investment Portal" };

export default function LoginPage() {
  return (
    <main className="grid flex-1 lg:grid-cols-[1.1fr_1fr]">
      {/* Brand panel: a band on mobile, the left half on desktop */}
      <section className="relative flex flex-col justify-between overflow-hidden bg-brand-navy px-8 py-8 text-white lg:px-14 lg:py-12">
        <GridLines />
        <Wordmark inverted className="relative" />

        <div className="relative my-10 hidden max-w-lg lg:block">
          <p className="mb-5 text-xs font-medium uppercase tracking-[0.22em] text-white/50">
            Global Investment Portal
          </p>
          <h1 className="text-5xl leading-[1.1]">
            Commercial real estate opportunities, privately curated.
          </h1>
          <p className="mt-6 text-base leading-relaxed text-white/65">
            Discover, analyse and act on investment opportunities across the
            Knight Frank international network, all in one secure place.
          </p>
          <dl className="mt-12 grid grid-cols-3 gap-6 border-t border-white/15 pt-6">
            {[
              ["8", "Global regions"],
              ["6", "Asset classes"],
              ["NDA", "Protected access"],
            ].map(([value, label]) => (
              <div key={label}>
                <dt className="sr-only">{label}</dt>
                <dd className="font-heading text-3xl">{value}</dd>
                <dd className="mt-1 text-xs text-white/50">{label}</dd>
              </div>
            ))}
          </dl>
        </div>

        <p className="relative hidden text-xs text-white/40 lg:block">
          Confidential. For authorised Knight Frank clients only.
        </p>
      </section>

      {/* Sign-in form */}
      <section className="flex items-center justify-center px-6 py-12 lg:px-16">
        <div className="w-full max-w-sm animate-in fade-in slide-in-from-bottom-2 duration-500">
          <h2 className="text-3xl text-brand-navy">Sign in</h2>
          <p className="mt-2 mb-8 text-sm text-muted-foreground">
            Access your private investment portal.
          </p>
          <LoginForm demoAccounts={listDemoAccounts()} />
          <p className="mt-8 text-center text-[11px] text-muted-foreground/80">
            Prototype · people and companies are fictional · UK listings from Knight Frank&apos;s
            October 2024 tracker; other regions are sample data
          </p>
        </div>
      </section>
    </main>
  );
}

/** Subtle architectural grid in the brand panel: no image needed. */
function GridLines() {
  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full text-white/[0.06]"
    >
      <defs>
        <pattern id="kf-grid" width="56" height="56" patternUnits="userSpaceOnUse">
          <path d="M56 0H0V56" fill="none" stroke="currentColor" strokeWidth="1" />
        </pattern>
        <linearGradient id="kf-fade" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor="white" stopOpacity="1" />
        </linearGradient>
        <mask id="kf-mask">
          <rect width="100%" height="100%" fill="url(#kf-fade)" />
        </mask>
      </defs>
      <rect width="100%" height="100%" fill="url(#kf-grid)" mask="url(#kf-mask)" />
    </svg>
  );
}
