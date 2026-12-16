import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { requireUser } from "@/lib/auth";
import { REGIONS, type RegionId, regionLabel } from "@/lib/taxonomy";

// Placeholder: the full listings portal (filters, cards, AI assistant) is built
// once the dataset is in. Kept so that region links already work end to end.
export default async function PortalPage({
  searchParams,
}: PageProps<"/portal">) {
  const user = await requireUser();
  const { region } = await searchParams;
  const valid = REGIONS.some((r) => r.id === region);

  return (
    <>
      <AppHeader user={user} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-12">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
          Opportunities
        </p>
        <h1 className="mt-3 text-4xl text-brand-navy">
          {valid ? regionLabel(region as RegionId) : "All regions"}
        </h1>
        <p className="mt-4 max-w-xl text-muted-foreground">
          Listings, filters and the AI assistant appear here once the Knight Frank
          sample dataset is loaded.
        </p>
        <Link href="/" className="mt-8 inline-block text-sm text-brand-navy underline underline-offset-4">
          ← Back to regions
        </Link>
      </main>
    </>
  );
}
