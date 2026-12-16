import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { requireUser } from "@/lib/auth";
import { getProperty } from "@/lib/properties";

// Placeholder: the full institutional detail page (gallery, metrics, highlights,
// NDA gate, IM download, enquiry) is built in Phase 6.
export default async function PropertyPage({ params }: PageProps<"/property/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const p = getProperty(id);
  if (!p) notFound();
  const locked = p.confidential && user.role === "investor";

  return (
    <>
      <AppHeader user={user} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-12">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
          {locked ? "Confidential opportunity" : `${p.city}, ${p.country}`}
        </p>
        <h1 className="mt-3 text-4xl text-brand-navy">
          {locked ? "Off-market opportunity" : p.name}
        </h1>
        <p className="mt-4 max-w-xl text-muted-foreground">
          The full property page is coming in the next build.
        </p>
        <Link href="/" className="mt-8 inline-block text-sm text-brand-navy underline underline-offset-4">
          ← Back
        </Link>
      </main>
    </>
  );
}
