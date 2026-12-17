import { Logo } from "@/components/brand/logo";

/** Footer on every page. Says plainly that this is a prototype. */
export function AppFooter({ advisorName }: { advisorName?: string }) {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-5 py-6 text-xs text-muted-foreground md:flex-row md:items-center md:justify-between md:px-8 xl:px-12">
        <span className="flex items-center gap-3">
          <Logo className="h-5" />
          Prototype built for Knight Frank technical assessment · Listings outside the UK are illustrative
        </span>
        <span>
          {advisorName ? `Your advisor: ${advisorName} · ` : ""}UK listings: KF Private Office tracker, Oct 2024
        </span>
      </div>
    </footer>
  );
}
