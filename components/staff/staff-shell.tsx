import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { ROLE_LABEL } from "@/lib/roles";
import type { User } from "@/lib/types";

/** The advisor workspace frame: ivory canvas, centred up to 1320px, serif title. */
export function StaffShell({ user, title, intro, children }: { user: User; title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <AppHeader user={user} />
      <main className="flex-1 bg-[#faf9f6]">
        <div className="mx-auto w-full max-w-[1320px] px-5 pb-14 pt-10 md:px-8">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Knight Frank / {ROLE_LABEL[user.role]}</p>
          <h1 className="mt-2 text-[34px] leading-tight text-ink md:text-[40px]">{title}</h1>
          {intro && <div className="mt-2 max-w-[760px] text-[14px] text-muted-foreground">{intro}</div>}
          <div className="mt-8">{children}</div>
        </div>
      </main>
      <AppFooter />
    </>
  );
}
