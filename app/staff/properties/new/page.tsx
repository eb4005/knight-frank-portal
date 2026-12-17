import type { Metadata } from "next";
import { AddPropertyForm } from "@/components/admin/add-property-form";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { PageBar } from "@/components/page-bar";
import { PageIntro } from "@/components/page-intro";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Add property | Knight Frank" };

export default async function AddPropertyPage() {
  const user = await requireUser(["admin"]);
  return (
    <>
      <AppHeader user={user} />
      <PageBar
        crumbs={[
          { href: "/staff", label: "Overview" },
          { href: "/staff/properties", label: "Manage properties" },
          { label: "Add property" },
        ]}
      />
      <main className="flex-1 bg-warm-2/40">
        <div className="mx-auto w-full max-w-[1440px] px-5 py-12 md:px-8 xl:px-12">
          <PageIntro eyebrow="Admin" title="Add property">
            Upload the brochure to pre-fill the listing, or type it in. Nothing goes live until you
            review it and press Publish.
          </PageIntro>
          <AddPropertyForm />
        </div>
      </main>
      <AppFooter />
    </>
  );
}
