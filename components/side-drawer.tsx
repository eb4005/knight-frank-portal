"use client";

import { useRef } from "react";
import { SheetContent } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/**
 * The ivory panel that slides in from the right (document preview, investor
 * summary, user access). It is opened by one of many row buttons, so it
 * remembers which one and gives the keyboard focus back to it on closing.
 */
export function SideDrawer({ className, ...props }: React.ComponentProps<typeof SheetContent>) {
  const opener = useRef<Element | null>(null);
  return (
    <SheetContent
      onOpenAutoFocus={() => {
        opener.current = document.activeElement;
      }}
      onCloseAutoFocus={(e) => {
        e.preventDefault();
        if (opener.current instanceof HTMLElement) opener.current.focus();
      }}
      className={cn("gap-0 overflow-y-auto bg-[#faf9f6] duration-300 motion-reduce:animate-none data-[side=right]:w-full data-[side=right]:sm:max-w-[470px]", className)}
      {...props}
    />
  );
}
