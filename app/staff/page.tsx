import { AppHeader } from "@/components/app-header";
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
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-12">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
          {ROLE_LABEL[user.role]}
        </p>
        <h1 className="mt-3 text-4xl text-brand-navy">
          {user.role === "admin" ? "Platform dashboard" : "Your clients"}
        </h1>

        <section className="mt-10">
          <h2 className="text-xl text-brand-navy">
            {user.role === "admin" ? "All investors" : "Assigned investors"}
          </h2>
          <div className="mt-4 overflow-hidden rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-secondary text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 font-medium">Investor</th>
                  <th className="px-5 py-3 font-medium">Organisation</th>
                  <th className="hidden px-5 py-3 font-medium md:table-cell">Mandate</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {clients.map((c) => (
                  <tr key={c.id}>
                    <td className="px-5 py-4">
                      <p className="font-medium">{c.name}</p>
                      <p className="text-xs text-muted-foreground">{c.title}</p>
                    </td>
                    <td className="px-5 py-4">{c.organisation}</td>
                    <td className="hidden px-5 py-4 text-muted-foreground md:table-cell">
                      {c.mandate &&
                        [
                          ...c.mandate.regions.map(regionLabel),
                          ...c.mandate.assetClasses.map((a) => assetClassLabel(a, true)),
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
      </main>
    </>
  );
}
