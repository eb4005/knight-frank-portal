import type { Metadata } from "next";
import Image from "next/image";
import { Logo } from "@/components/brand/logo";
import { getProperties } from "@/lib/properties";
import { ASSET_CLASSES, REGIONS } from "@/lib/taxonomy";
import { listDemoAccounts } from "@/lib/users";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in | Knight Frank Capital Access" };

/**
 * Demo mode shows the reviewer accounts under "Demo accounts" (collapsed).
 * On by default for the prototype; set KF_DEMO_MODE=off to hide them.
 */
const DEMO_MODE = process.env.KF_DEMO_MODE !== "off";

// Sign-in ("Panorama" design): a full-screen London photograph, the pitch
// name at the bottom left on a soft dark gradient, and a white sign-in card on
// the right. On narrow screens the card is centred and the page scrolls.
export default async function LoginPage() {
  const stats = [
    { value: (await getProperties()).length, label: "Live opportunities" },
    { value: REGIONS.length, label: "Global regions" },
    { value: ASSET_CLASSES.length, label: "Asset classes" },
  ];
  return (
    <main className="relative isolate min-h-svh flex-1 overflow-x-hidden bg-ink">
      {/* Illustrative AI-generated image (not a real asset), 1586px wide */}
      <Image
        src="/images/capital-access/sign-in-london.jpg"
        alt=""
        fill
        priority
        quality={90}
        sizes="100vw"
        className="-z-20 object-cover object-center"
      />
      {/* A light wash over the whole photo, and a darker corner behind the product name */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(6,25,32,0.33),rgba(21,35,46,0.13)),linear-gradient(20deg,rgba(7,16,19,0.82),rgba(7,16,19,0)_62%)]"
      />

      <div className="mx-auto grid min-h-svh w-full max-w-[1600px] items-center gap-8 px-4 pb-14 pt-12 md:grid-cols-[minmax(0,1fr)_min(435px,46vw)] md:gap-[6%] md:px-[5%] lg:px-[9%]">
        <div className="max-w-[620px] text-center text-white [text-shadow:0_2px_20px_rgba(0,0,0,0.45)] md:mb-[4%] md:self-end md:text-left">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-white/80">
            Private investor portal · By invitation
          </p>
          <h1 className="mt-4 text-4xl leading-[1.04] md:text-[56px]">
            Commercial real estate opportunities, privately curated.
          </h1>
          <p className="mx-auto mt-5 max-w-[480px] text-base leading-relaxed text-white/85 md:mx-0">
            Institutional-grade investments across eight global regions, matched to your mandate
            and released under NDA.
          </p>
          <dl className="mt-8 hidden border-t border-white/30 sm:flex sm:justify-center md:justify-start">
            {stats.map((s) => (
              <div key={s.label} className="mr-9 border-r border-white/25 pr-9 pt-5 last:mr-0 last:border-0 last:pr-0">
                <dt className="sr-only">{s.label}</dt>
                <dd className="font-heading text-[34px] leading-none tabular-nums">{s.value}</dd>
                <dd className="mt-2 text-xs text-white/75">{s.label}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mx-auto w-full max-w-[435px] rounded-[26px] bg-white px-6 py-7 text-ink shadow-[0_18px_70px_rgba(0,0,0,0.13)] sm:px-10 sm:py-9">
          <div className="flex items-center gap-4">
            <Logo className="h-9" />
            <span className="border-l border-ink/20 pl-4 font-heading text-lg text-ink">Capital Access</span>
          </div>
          <h2 className="mt-7 text-[40px] leading-[1.1] tracking-[-0.03em]">Sign in</h2>
          <p className="mb-6 mt-2 text-[15px] text-muted-foreground">
            Your mandate, favourites and advisor in one place.
          </p>
          <LoginForm demoAccounts={DEMO_MODE ? listDemoAccounts() : []} />
          <p className="mt-5 text-xs text-muted-foreground">Interactive prototype · Sample data</p>
        </div>
      </div>

      <p className="absolute inset-x-0 bottom-0 px-4 pb-3 text-center text-[10px] text-white/60 md:px-[5%] md:text-right lg:px-[9%]">
        Prototype built for Knight Frank technical assessment · Illustrative AI-generated image, not a Knight Frank asset
      </p>
    </main>
  );
}
