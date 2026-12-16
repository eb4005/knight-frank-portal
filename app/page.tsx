import { Wordmark } from "@/components/brand/wordmark";

// Phase 1 holding page. Replaced by the login → landing flow in Phase 3.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col bg-brand-navy text-white">
      <header className="px-8 py-6">
        <Wordmark inverted />
      </header>

      <section className="flex flex-1 flex-col justify-center px-8 pb-24 md:px-16">
        <p className="mb-4 text-xs font-medium uppercase tracking-[0.2em] text-white/60">
          Private client platform
        </p>
        <h1 className="max-w-2xl text-4xl leading-tight md:text-6xl">
          Global Investment Portal
        </h1>
        <p className="mt-6 max-w-xl text-lg text-white/70">
          Commercial real estate opportunities from across the Knight Frank
          international network, in one secure place.
        </p>
        <p className="mt-10 text-sm text-white/40">Prototype in development</p>
      </section>
    </main>
  );
}
