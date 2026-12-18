"use client";

import { CalendarClock, FileText, KeyRound, LogOut, Menu, MessageSquare, ScrollText, Target, UserRound, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { clearChats } from "@/components/assistant/assistant-panel";
import { useShortlist } from "@/components/property/use-shortlist";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export type NavItem = { href: string; label: string };

/** Which nav item a page belongs to (detail pages count as Opportunities). */
function isActive(href: string, pathname: string) {
  if (href === "/") return pathname === "/";
  if (href === "/portal") return pathname.startsWith("/portal") || pathname.startsWith("/property");
  // Staff home covers the client pages; property management has its own item.
  if (href === "/staff") return pathname === "/staff";
  if (href === "/staff/investors") return pathname.startsWith("/staff/investors") || pathname.startsWith("/staff/clients");
  if (href === "/favourites") return pathname.startsWith("/favourites") || pathname.startsWith("/compare");
  return pathname.startsWith(href);
}

function useLabel(userId: string, showCount: boolean) {
  const { ids } = useShortlist(userId);
  return (item: NavItem) =>
    item.href === "/favourites" && showCount && ids.length > 0 ? `${item.label} · ${ids.length}` : item.label;
}

/** Desktop navigation: the active page is underlined in crimson. */
export function NavLinks({ items, userId, showCount }: { items: NavItem[]; userId: string; showCount: boolean }) {
  const pathname = usePathname();
  const label = useLabel(userId, showCount);
  return (
    <nav aria-label="Main" className="hidden h-full items-stretch gap-5 lg:flex xl:gap-7">
      {items.map((item) => {
        const on = isActive(item.href, pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "flex items-center border-b-2 pt-0.5 text-[13px] transition-colors",
              on ? "border-crimson text-ink" : "border-transparent text-muted-foreground hover:text-ink",
            )}
          >
            {label(item)}
          </Link>
        );
      })}
    </nav>
  );
}

/** Mobile navigation in a slide-over panel. */
export function MobileNav({
  items,
  userId,
  showCount,
  logout,
  links = [],
}: {
  items: NavItem[];
  userId: string;
  showCount: boolean;
  logout: () => Promise<void>;
  links?: AccountLink[];
}) {
  const pathname = usePathname();
  const label = useLabel(userId, showCount);
  return (
    <Sheet>
      <SheetTrigger
        className="flex size-10 items-center justify-center rounded-lg text-ink hover:bg-warm lg:hidden"
        aria-label="Open menu"
      >
        <Menu className="size-5" />
      </SheetTrigger>
      <SheetContent side="right" className="w-72 gap-0 p-0">
        <SheetTitle className="border-b px-6 py-5 font-heading text-xl font-normal">Menu</SheetTitle>
        <SheetDescription className="sr-only">Main navigation</SheetDescription>
        <nav aria-label="Main" className="flex flex-col py-2">
          {items.map((item) => {
            const on = isActive(item.href, pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "border-l-2 px-6 py-3 text-sm",
                  on ? "border-crimson font-medium text-ink" : "border-transparent text-muted-foreground",
                )}
              >
                {label(item)}
              </Link>
            );
          })}
          {/* Account pages that aren't already in the list above. */}
          {links.filter((l) => !items.some((i) => i.href === l.href)).map((l) => (
            <Link key={l.href} href={l.href} className="flex items-center gap-2 border-l-2 border-transparent px-6 py-3 text-sm text-muted-foreground">
              {l.label}
              <Count n={l.count} />
            </Link>
          ))}
        </nav>
        <form action={logout} onSubmit={clearChats} className="mt-auto border-t p-4">
          <button type="submit" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-ink">
            <LogOut className="size-4" /> Sign out
          </button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

const ACCOUNT_ICON = { profile: UserRound, mandate: Target, meetings: CalendarClock, enquiries: MessageSquare, documents: FileText, investors: Users, access: KeyRound, audit: ScrollText };

export type AccountLink = { href: string; label: string; icon: keyof typeof ACCOUNT_ICON; count?: number };

/** A small crimson count, shown only when something is waiting. */
function Count({ n }: { n?: number }) {
  if (!n) return null;
  return (
    <span data-account-count className="ml-auto rounded-full bg-crimson px-1.5 text-[11px] font-semibold leading-[18px] text-white">
      {n}
      <span className="sr-only"> waiting for your answer</span>
    </span>
  );
}

/** Avatar with a small menu: who you are, shortcuts for your role, and sign out. */
export function AvatarMenu({
  initials,
  name,
  detail,
  logout,
  links = [],
}: {
  initials: string;
  name: string;
  detail: string;
  logout: () => Promise<void>;
  links?: AccountLink[];
}) {
  const waiting = links.reduce((t, l) => t + (l.count ?? 0), 0);
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-semibold text-white outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-ink"
        aria-label={`Account: ${name}${waiting ? `, ${waiting} waiting` : ""}`}
      >
        {initials}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={10}
          className="z-50 w-64 rounded-panel border bg-white p-2 shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0"
        >
          <div className="px-3 py-2.5">
            <p className="text-sm font-medium text-ink">{name}</p>
            <p className="text-xs text-muted-foreground">{detail}</p>
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          {links.map((l) => {
            const Icon = ACCOUNT_ICON[l.icon];
            return (
              <DropdownMenu.Item key={l.href} asChild>
                <Link href={l.href} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink outline-none data-[highlighted]:bg-warm-2">
                  <Icon className="size-4" aria-hidden /> {l.label}
                  <Count n={l.count} />
                </Link>
              </DropdownMenu.Item>
            );
          })}
          {links.length > 0 && <DropdownMenu.Separator className="my-1 h-px bg-line" />}
          <form action={logout} onSubmit={clearChats}>
            {/* Keep the menu open on select: closing it would unmount this form
                before the browser submits it. The logout redirect leaves the page. */}
            <DropdownMenu.Item asChild onSelect={(e) => e.preventDefault()}>
              <button
                type="submit"
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-ink outline-none data-[highlighted]:bg-warm-2"
              >
                <LogOut className="size-4" /> Sign out
              </button>
            </DropdownMenu.Item>
          </form>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
