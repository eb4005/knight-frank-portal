"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { markNotificationsReadAction } from "@/app/actions/notifications";
import { cn } from "@/lib/utils";

export type BellItem = { key: string; at: string; text: string; href: string; unread: boolean };

function ago(iso: string) {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.round(min / 60)} h ago`;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" }).format(new Date(iso));
}

/** The bell: real events since this person last read them, newest first. */
export function NotificationBell({ items, unread }: { items: BellItem[]; unread: number }) {
  const [pending, start] = useTransition();
  const markRead = () => start(() => markNotificationsReadAction());

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        data-notification-bell
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        className="relative flex size-9 shrink-0 items-center justify-center rounded-full text-ink outline-none hover:bg-warm-2 focus-visible:ring-2 focus-visible:ring-ink"
      >
        <Bell className="size-[18px]" aria-hidden />
        {unread > 0 && (
          <span data-unread-count className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full border-2 border-white bg-crimson px-1 text-center text-[10px] font-semibold leading-[14px] text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={10}
          collisionPadding={12}
          data-notifications
          className="z-50 w-[340px] max-w-[calc(100vw-24px)] rounded-panel border bg-white p-2 shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0"
        >
          <div className="flex items-center justify-between px-3 py-2">
            <p className="text-sm font-medium text-ink">Notifications</p>
            {unread > 0 && (
              <button type="button" onClick={markRead} disabled={pending} className="text-xs text-crimson underline-offset-4 hover:underline disabled:opacity-50">
                Mark all as read
              </button>
            )}
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          {items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">Nothing yet. Updates on meetings and enquiries will appear here.</p>
          ) : (
            <div className="max-h-[360px] overflow-y-auto">
              {items.map((n) => (
                <DropdownMenu.Item key={n.key} asChild>
                  <Link
                    href={n.href}
                    data-notification
                    data-unread={n.unread || undefined}
                    className="flex gap-2.5 rounded-lg px-3 py-2.5 text-sm outline-none data-[highlighted]:bg-warm-2"
                  >
                    <span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.unread ? "bg-crimson" : "bg-transparent")} />
                    <span className="min-w-0">
                      <span className={cn("block leading-snug", n.unread ? "font-medium text-ink" : "text-muted-foreground")}>
                        {n.text}
                        {n.unread && <span className="sr-only"> (unread)</span>}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">{ago(n.at)}</span>
                    </span>
                  </Link>
                </DropdownMenu.Item>
              ))}
            </div>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
