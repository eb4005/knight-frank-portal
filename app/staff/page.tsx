import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { PageBar } from "@/components/page-bar";
import { PageIntro } from "@/components/page-intro";
import { requireUser } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/roles";
import { assetClassLabel, regionLabel } from "@/lib/taxonomy";
import { listClientsOf } from "@/lib/users";

// Staff home (advisor + admin). Activity feed, enquiries, NDA approvals and
// property management are added in later phases.
export default async function StaffHome() {
  const user = await requireUser(["advisor", "admin"]);
  // The advisor sees their own clients; the admin sees every client (all assigned to a1 in the demo).
  const clients = listClientsOf("a1");

  return (
    <>
      <AppHeader user={user} />
      <PageBar
        crumbs={[{ label: user.role === "admin" ? "Overview" : "Clients" }]}
      />
      <main className="flex-1 bg-white">
        <div className="mx-auto w-full max-w-[1440px] px-5 py-12 md:px-8 xl:px-12">
          <PageIntro
            eyebrow={ROLE_LABEL[user.role]}
            title={
              user.role === "admin" ? "Platform dashboard" : "Your clients"
            }
          />

          <section className="mt-10">
            <h2 className="text-2xl text-ink">
              {user.role === "admin" ? "All investors" : "Assigned investors"}
            </h2>
            <div className="mt-5 overflow-hidden rounded-panel border border-line">
              <table className="w-full text-left text-sm">
                <thead className="bg-warm-2 text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3 font-medium">Investor</th>
                    <th className="px-5 py-3 font-medium">Organisation</th>
                    <th className="hidden px-5 py-3 font-medium md:table-cell">
                      Mandate
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {clients.map((c) => (
                    <tr key={c.id}>
                      <td className="px-5 py-4">
                        <p className="font-medium text-ink">{c.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {c.title}
                        </p>
                      </td>
                      <td className="px-5 py-4">{c.organisation}</td>
                      <td className="hidden px-5 py-4 text-muted-foreground md:table-cell">
                        {c.mandate &&
                          [
                            ...c.mandate.regions.map(regionLabel),
                            ...c.mandate.assetClasses.map((a) =>
                              assetClassLabel(a, true),
                            ),
                          ].join(" · ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <p className="mt-10 text-sm text-muted-foreground">
            Client activity, enquiries, NDA approvals
            {user.role === "admin" ? " and property management" : ""} are coming
            in a later build.
          </p>
        </div>
      </main>
      <AppFooter />
    </>
  );
}
