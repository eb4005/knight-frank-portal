import { ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { PageBar } from "@/components/page-bar";
import { PageIntro } from "@/components/page-intro";
import {
  ActivityFeed,
  EnquiryList,
  NdaRegister,
  SectionTitle,
  Stat,
} from "@/components/staff/staff-ui";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { timeAgo } from "@/lib/format";
import { getAllProperties } from "@/lib/properties";
import { ROLE_LABEL } from "@/lib/roles";
import { buildFeed, clientFiles, type ClientFile, propertyIndex } from "@/lib/staff-data";
import { assetClassLabel, regionLabel } from "@/lib/taxonomy";
import { getCatalogue } from "@/lib/catalogue";

// Staff home (advisor + admin): what clients are doing, enquiries to answer,
// NDAs to review. The admin also gets a platform summary and property management.
export default async function StaffHome() {
  const user = await requireUser(["advisor", "admin"]);
  const admin = user.role === "admin";
  const [files, properties] = await Promise.all([clientFiles(user), propertyIndex()]);

  const enquiries = files
    .flatMap((f) => f.enquiries.map((e) => ({ ...e, client: f.client })))
    // Open ones first, then newest.
    .sort((a, b) => Number(!!a.handledAt) - Number(!!b.handledAt) || b.at.localeCompare(a.at));
  const open = enquiries.filter((e) => !e.handledAt).length;
  const ndas = files
    .flatMap((f) => f.ndas.map((n) => ({ ...n, client: f.client })))
    .sort((a, b) => Number(!!a.confirmedAt) - Number(!!b.confirmedAt) || b.signedAt.localeCompare(a.signedAt));
  const toConfirm = ndas.filter((n) => !n.confirmedAt).length;
  const views = files.reduce((s, f) => s + f.viewsThisWeek, 0);

  return (
    <>
      <AppHeader user={user} />
      <PageBar crumbs={[{ label: admin ? "Overview" : "Clients" }]} />
      <main className="flex-1 bg-warm-2/40">
        <div className="mx-auto w-full max-w-[1440px] px-5 py-12 md:px-8 xl:px-12">
          <PageIntro
            eyebrow={ROLE_LABEL[user.role]}
            title={admin ? "Platform overview" : "Your clients"}
            actions={
              admin && (
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="lg" className="px-4">
                    <Link href="/staff/properties">Manage properties</Link>
                  </Button>
                  <Button asChild size="lg" className="px-4">
                    <Link href="/staff/properties/new">
                      <Plus /> Add property
                    </Link>
                  </Button>
                </div>
              )
            }
          >
            What your clients are looking at, enquiries to answer and NDAs to review. Prototype: activity
            comes from this browser (sign in as an investor, then as staff), plus a little history
            marked &ldquo;Sample&rdquo;.
          </PageIntro>

          {admin && <PlatformSummary />}

          <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Clients" value={files.length} note={admin ? "All investors" : "Assigned to you"} />
            <Stat label="Open enquiries" value={open} alert={open > 0} note={`${enquiries.length} in total`} />
            <Stat label="NDAs to confirm" value={toConfirm} alert={toConfirm > 0} note={`${ndas.length} signed`} />
            <Stat label="Deal views" value={views} note="Last 7 days" />
          </div>

          <div className="mt-12 grid gap-12 lg:grid-cols-3 lg:gap-10">
            <div className="space-y-12 lg:col-span-2">
              <section aria-labelledby="enquiries">
                <SectionTitle aside={open ? `${open} open` : "All handled"}>
                  <span id="enquiries">Enquiries</span>
                </SectionTitle>
                <EnquiryList
                  enquiries={enquiries}
                  properties={properties}
                  empty="No enquiries yet. When a client uses “Speak to Knight Frank” on a property, it appears here."
                />
              </section>

              <section aria-labelledby="activity">
                <SectionTitle aside="Newest first">
                  <span id="activity">Client activity</span>
                </SectionTitle>
                <ActivityFeed items={buildFeed(files, 20)} properties={properties} />
              </section>
            </div>

            <div className="space-y-12">
              <section aria-labelledby="clients">
                <SectionTitle>
                  <span id="clients">{admin ? "All investors" : "Assigned investors"}</span>
                </SectionTitle>
                <ul className="space-y-3">
                  {files.map((f) => (
                    <ClientCard key={f.client.id} file={f} />
                  ))}
                </ul>
              </section>

              <section aria-labelledby="ndas">
                <SectionTitle aside={toConfirm ? `${toConfirm} to confirm` : undefined}>
                  <span id="ndas">NDA register</span>
                </SectionTitle>
                <NdaRegister ndas={ndas} properties={properties} />
              </section>
            </div>
          </div>
        </div>
      </main>
      <AppFooter />
    </>
  );
}

function ClientCard({ file: f }: { file: ClientFile }) {
  const m = f.client.mandate;
  const open = f.enquiries.filter((e) => !e.handledAt).length;
  return (
    <li>
      <Link
        href={`/staff/clients/${f.client.id}`}
        className="group block rounded-panel border border-line bg-white p-5 transition-colors hover:border-ink/30"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium text-ink group-hover:text-crimson">{f.client.name}</p>
            <p className="text-xs text-muted-foreground">{f.client.organisation}</p>
          </div>
          <ChevronRight className="mt-0.5 size-4 text-muted-foreground" aria-hidden />
        </div>
        {m && (
          <p className="mt-3 text-xs text-muted-foreground">
            {[...m.regions.map(regionLabel), ...m.assetClasses.map((a) => assetClassLabel(a, true))].join(" · ")}
          </p>
        )}
        <dl className="mt-4 grid grid-cols-4 gap-2 border-t border-line pt-3 text-center">
          <Mini label="Views" value={f.viewsThisWeek} />
          <Mini label="Saved" value={f.saved.length} />
          <Mini label="NDAs" value={f.ndas.length} />
          <Mini label="Open" value={open} alert={open > 0} />
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">
          {f.lastActive ? `Last active ${timeAgo(f.lastActive)}` : "No activity yet"}
        </p>
      </Link>
    </li>
  );
}

function Mini({ label, value, alert }: { label: string; value: number; alert?: boolean }) {
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</dt>
      <dd className={`font-heading text-xl tabular-nums ${alert ? "text-crimson" : "text-ink"}`}>{value}</dd>
    </div>
  );
}

/** Admin only: the state of the listings. */
async function PlatformSummary() {
  const [all, { added }] = await Promise.all([getAllProperties(), getCatalogue()]);
  const live = all.filter((p) => p.status !== "archived");
  return (
    <section aria-label="Listings" className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Stat label="Live listings" value={live.length} note={`${live.filter((p) => p.status === "under-offer").length} under offer`} />
      <Stat label="Off-market" value={live.filter((p) => p.confidential).length} note="NDA required" />
      <Stat label="Added by admin" value={added.length} note="Through Add property" />
      <Stat label="Archived" value={all.length - live.length} note="Hidden from investors" />
    </section>
  );
}
