import { LogOut } from "lucide-react";
import Link from "next/link";
import { logout } from "@/app/login/actions";
import { Wordmark } from "@/components/brand/wordmark";
import { homeFor, ROLE_LABEL } from "@/lib/roles";
import type { User } from "@/lib/types";

const NAV = {
  investor: [
    { href: "/", label: "Explore" },
    { href: "/portal", label: "Opportunities" },
  ],
  advisor: [
    { href: "/staff", label: "Clients" },
    { href: "/portal", label: "Opportunities" },
  ],
  admin: [
    { href: "/staff", label: "Dashboard" },
    { href: "/portal", label: "Opportunities" },
  ],
} as const;

export function AppHeader({ user }: { user: User }) {
  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");

  return (
    <header className="sticky top-0 z-40 border-b bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-6">
        <Link href={homeFor(user.role)} aria-label="Home">
          <Wordmark className="text-lg" />
        </Link>

        <nav className="hidden items-center gap-6 text-sm md:flex">
          {NAV[user.role].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-muted-foreground transition-colors hover:text-brand-navy"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-4">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-medium leading-tight">{user.name}</p>
            <p className="text-xs leading-tight text-muted-foreground">
              {user.role === "investor" ? user.organisation : ROLE_LABEL[user.role]}
            </p>
          </div>
          <span className="flex size-9 items-center justify-center rounded-full bg-brand-navy text-xs font-semibold text-white">
            {initials}
          </span>
          <form action={logout}>
            <button
              type="submit"
              className="flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-brand-navy"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="size-4" />
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
