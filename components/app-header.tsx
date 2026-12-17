import Link from "next/link";
import { logout } from "@/app/login/actions";
import { Logo } from "@/components/brand/logo";
import { CommandBar } from "@/components/header/command-bar";
import { AvatarMenu, MobileNav, NavLinks, type NavItem } from "@/components/header/nav-links";
import { homeFor, ROLE_LABEL } from "@/lib/roles";
import { buildSearchIndex } from "@/lib/search-index";
import type { User } from "@/lib/types";

// The header on every signed-in page: logo, main navigation, the ⌘K search
// bar and the account menu. Staff don't have a shortlist or documents.

const NAV: Record<User["role"], NavItem[]> = {
  investor: [
    { href: "/", label: "Overview" },
    { href: "/portal", label: "Opportunities" },
    { href: "/favourites", label: "Favourites" },
    { href: "/documents", label: "Documents" },
    { href: "/research", label: "Research" },
  ],
  advisor: [
    { href: "/staff", label: "Clients" },
    { href: "/portal", label: "Opportunities" },
    { href: "/research", label: "Research" },
  ],
  admin: [
    { href: "/staff", label: "Overview" },
    { href: "/staff/properties", label: "Properties" },
    { href: "/portal", label: "Opportunities" },
    { href: "/research", label: "Research" },
  ],
};

export async function AppHeader({ user }: { user: User }) {
  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
  const items = NAV[user.role];
  const investor = user.role === "investor";
  const detail = investor ? user.organisation : ROLE_LABEL[user.role];

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white">
      <div className="mx-auto flex h-[68px] max-w-[1440px] items-stretch gap-8 px-5 md:px-8 xl:px-12">
        <ProductMark href={homeFor(user.role)} />
        <NavLinks items={items} userId={user.id} showCount={investor} />
        <div className="ml-auto flex items-center gap-3">
          <div className="md:w-[280px] xl:w-[360px]">
            <CommandBar items={await buildSearchIndex(user)} userId={user.id} investor={investor} />
          </div>
          <AvatarMenu initials={initials} name={user.name} detail={detail} logout={logout} />
          <MobileNav items={items} userId={user.id} showCount={investor} logout={logout} />
        </div>
      </div>
    </header>
  );
}

/** Logo + "Capital Access". The logo is always Knight Frank crimson; `onDark` lightens the text beside it. */
export function ProductMark({ href, onDark = false }: { href?: string; onDark?: boolean }) {
  const content = (
    <span className="flex items-center gap-3">
      <Logo className="h-8" />
      <span
        className={`hidden border-l pl-3 font-heading text-[15px] sm:inline ${
          onDark ? "border-white/40 text-white/90" : "border-ink/25 text-ink/70"
        }`}
      >
        Capital Access
      </span>
    </span>
  );
  return href ? (
    <Link href={href} aria-label="Knight Frank Capital Access: home" className="flex shrink-0 items-center">
      {content}
    </Link>
  ) : (
    content
  );
}
