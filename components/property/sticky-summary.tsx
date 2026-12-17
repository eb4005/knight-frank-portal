"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * A slim bar under the site header with the name, price and the main action.
 * It appears once the property's title block (marked data-detail-top) has
 * scrolled out of view, as on Knight Frank's own property pages.
 */
export function StickySummary({ title, price, children }: { title: string; price: string; children?: React.ReactNode }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = document.querySelector("[data-detail-top]");
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting && e.boundingClientRect.top < 0), {
      rootMargin: "-68px 0px 0px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      data-sticky-summary
      aria-hidden={!show}
      inert={!show}
      className={cn(
        "fixed inset-x-0 top-[68px] z-30 border-b border-line bg-white/95 backdrop-blur transition-[opacity,transform] duration-200 motion-reduce:transition-none",
        show ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-2 opacity-0",
      )}
    >
      <div className="mx-auto flex min-h-16 max-w-[1440px] items-center justify-end gap-6 px-5 py-2 md:px-8 xl:px-12">
        <div className="min-w-0 text-right">
          <p className="truncate text-[15px] font-medium text-ink">{title}</p>
          <p className="text-[13px] tabular-nums text-muted-foreground">{price}</p>
        </div>
        {children}
      </div>
    </div>
  );
}
