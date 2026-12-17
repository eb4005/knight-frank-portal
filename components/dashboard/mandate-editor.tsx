"use client";

import { Loader2 } from "lucide-react";
import { startTransition, useActionState, useState } from "react";
import { updateMandate } from "@/app/actions/mandate";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ASSET_CLASSES, REGIONS } from "@/lib/taxonomy";
import type { Mandate } from "@/lib/types";

/** "Edit" on the mandate panel: change regions, asset classes, deal size and yield. */
/** `onLight`: the trigger sits on a white page (the Overview) rather than a dark panel. */
export function MandateEditor({ mandate: m, onLight = false }: { mandate: Mandate; onLight?: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(updateMandate, undefined);

  // Close once the server has saved it; the page re-renders with the new mandate.
  // (State adjusted during render when a new result arrives, not in an effect.)
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state?.ok) setOpen(false);
  }

  const box = "size-4 accent-crimson";
  const input = "h-10 w-full rounded-lg border bg-white px-3 text-sm text-ink outline-none focus:border-ink";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        className={
          onLight
            ? "border-b border-crimson pb-0.5 text-[13px] font-medium text-ink transition-colors hover:text-crimson"
            : "border-b border-crimson pb-0.5 text-xs font-medium text-white"
        }
      >
        Edit<span className="sr-only"> your investment mandate</span>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-panel p-0 sm:max-w-lg">
        {/* Submitting from a handler keeps the ticked boxes if the server returns an error. */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            startTransition(() => formAction(data));
          }}
        >
          <div className="border-b px-6 pb-4 pt-6">
            <DialogTitle className="font-heading text-2xl font-normal">Your investment mandate</DialogTitle>
            <DialogDescription className="mt-1 text-sm">
              Recommendations, match counts and &ldquo;Fits mandate&rdquo; notes follow these answers.
            </DialogDescription>
          </div>

          <div className="space-y-6 px-6 py-5">
            <fieldset>
              <legend className="mb-2 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Regions</legend>
              <div className="grid grid-cols-2 gap-2">
                {REGIONS.map((r) => (
                  <label key={r.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="regions" value={r.id} defaultChecked={m.regions.includes(r.id)} className={box} />
                    {r.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Asset classes</legend>
              <div className="grid grid-cols-2 gap-2">
                {ASSET_CLASSES.map((a) => (
                  <label key={a.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="assetClasses" value={a.id} defaultChecked={m.assetClasses.includes(a.id)} className={box} />
                    {a.short}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">
                Deal size (millions)
              </legend>
              <div className="grid grid-cols-[90px_1fr_1fr] gap-2">
                <select name="currency" defaultValue={m.currency} aria-label="Currency" className={input}>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                  <option value="USD">USD</option>
                </select>
                <input name="dealSizeMin" type="number" min={0} step="any" defaultValue={m.dealSizeMin} placeholder="Min" aria-label="Minimum deal size" className={input} />
                <input name="dealSizeMax" type="number" min={0} step="any" defaultValue={m.dealSizeMax} placeholder="Max" aria-label="Maximum deal size" className={input} />
              </div>
            </fieldset>

            <div className="grid grid-cols-2 items-end gap-4">
              <label className="text-sm">
                <span className="mb-2 block text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  Minimum yield (%)
                </span>
                <input name="minYield" type="number" min={0} max={30} step="0.25" defaultValue={m.minYield} placeholder="Any" className={input} />
              </label>
              <label className="flex h-10 items-center gap-2 text-sm">
                <input type="checkbox" name="freeholdOnly" defaultChecked={m.freeholdOnly} className={box} />
                Freehold only
              </label>
            </div>

            {state?.error && (
              <p role="alert" className="text-sm text-destructive">
                {state.error}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t bg-warm-2 px-6 py-4">
            <Button type="button" variant="outline" size="lg" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="lg" disabled={pending} className="min-w-28">
              {pending ? <Loader2 className="size-4 animate-spin" /> : "Save mandate"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
