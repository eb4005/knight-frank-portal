import { LOGO_HEIGHT, LOGO_SHAPES, LOGO_WIDTH } from "@/lib/logo-shapes";
import { cn } from "@/lib/utils";

// The Knight Frank logo, from the official SVG (public/brand/knight-frank-logo.svg).
// Inlined so its colour can follow the background: crimson on light surfaces,
// white on photos and dark panels.

export function Logo({
  className,
  tone = "crimson",
  title = "Knight Frank",
}: {
  className?: string;
  tone?: "crimson" | "white";
  title?: string;
}) {
  return (
    <svg
      viewBox={`0 0 ${LOGO_WIDTH} ${LOGO_HEIGHT}`}
      role="img"
      aria-label={title}
      className={cn("h-8 w-auto shrink-0", className)}
      fill={tone === "white" ? "#ffffff" : "var(--crimson)"}
    >
      {LOGO_SHAPES.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
