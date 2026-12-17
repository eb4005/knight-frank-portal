"use client";

import { useEffect, useRef } from "react";

/**
 * Cards fade up the first time they scroll into view (0.56s, 20px, staggered
 * by column), as in the Capital Access design. Each card animates once: cards
 * already shown do not replay when filters change. Off with reduced motion.
 */
export function useEmerge(trigger: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const observer = useRef<IntersectionObserver | null>(null);

  useEffect(() => {
    const grid = ref.current;
    if (!grid || !("IntersectionObserver" in window)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    observer.current ??= new IntersectionObserver(
      (entries, obs) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          target.classList.remove("kf-awaiting");
          target.classList.add("kf-pop");
          obs.unobserve(target);
        }
      },
      { threshold: 0.04, rootMargin: "0px 0px -3% 0px" },
    );
    const obs = observer.current;
    grid.querySelectorAll<HTMLElement>("[data-emerge]:not([data-emerged])").forEach((el) => {
      const step = el.offsetWidth + 18;
      const col = step > 0 ? Math.max(0, Math.round((el.offsetLeft - grid.offsetLeft) / step)) : 0;
      el.style.setProperty("--lag", `${col * 78}ms`);
      el.dataset.emerged = "";
      el.classList.add("kf-awaiting");
      obs.observe(el);
    });
  }, [trigger]);

  useEffect(() => () => observer.current?.disconnect(), []);
  return ref;
}
