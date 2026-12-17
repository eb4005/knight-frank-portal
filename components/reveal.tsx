"use client";

import { useEffect, useRef } from "react";

/**
 * Gentle scroll reveal: children marked `data-kf-reveal` fade and rise 14px the
 * first time they scroll into view (440ms, small stagger). Runs once per page
 * visit, never on numbers alone, and does nothing when the visitor prefers
 * reduced motion. Do not put `data-kf-reveal` on a map or any of its ancestors.
 */
export function Reveal({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => revealSection(ref.current), []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

function revealSection(root: HTMLElement | null) {
  if (
    !root ||
    typeof window === "undefined" ||
    !("IntersectionObserver" in window) ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  const running = new Set<Animation>();
  const observer = new IntersectionObserver(
    (entries) => {
      let step = 0;
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        if (!target.animate || target.matches(":focus-within")) continue;
        const anim = target.animate(
          [
            { opacity: 0.25, translate: "0 14px" },
            { opacity: 1, translate: "0 0" },
          ],
          {
            duration: 440,
            delay: Math.min(step++, 3) * 65,
            easing: "cubic-bezier(.22,1,.36,1)",
            fill: "backwards",
          },
        );
        running.add(anim);
        anim.onfinish = () => running.delete(anim);
      }
    },
    { threshold: 0.04 },
  );
  root.querySelectorAll("[data-kf-reveal]").forEach((node) => observer.observe(node));
  return () => {
    observer.disconnect();
    running.forEach((anim) => anim.cancel());
    running.clear();
  };
}
