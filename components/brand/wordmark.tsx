import { cn } from "@/lib/utils";

/**
 * Text placeholder for the Knight Frank logo.
 * Replace the contents with the official logo file (e.g. /public/brand/logo.svg)
 * once Knight Frank provides brand assets. Every page uses this one component.
 */
export function Wordmark({
  className,
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-heading text-xl font-semibold tracking-tight",
        inverted ? "text-white" : "text-brand-navy",
        className,
      )}
    >
      <span aria-hidden className="h-5 w-1 bg-brand-red" />
      Knight Frank
    </span>
  );
}
