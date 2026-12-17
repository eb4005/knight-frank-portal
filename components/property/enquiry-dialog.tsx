"use client";

import { CheckCircle2, Loader2, MessageSquare } from "lucide-react";
import { useActionState } from "react";
import type { EnquiryState } from "@/app/property/[id]/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const TOPICS = [
  { id: "pricing", label: "Pricing and terms" },
  { id: "viewing", label: "Arrange a viewing" },
  { id: "call", label: "Call with the deal team" },
  { id: "documents", label: "Data room access" },
];

/** "Speak to Knight Frank": a short enquiry that goes to the investor's advisor. */
export function EnquiryDialog({
  action,
  propertyName,
  advisorName,
  variant = "primary",
}: {
  action: (prev: EnquiryState, form: FormData) => Promise<EnquiryState>;
  propertyName: string;
  advisorName?: string;
  /** "outline" is for dark backgrounds (the navy advisor card); "compact" for the sticky bar. */
  variant?: "primary" | "outline" | "compact";
}) {
  const [state, formAction, pending] = useActionState(action, undefined);

  return (
    <Dialog>
      <DialogTrigger asChild>
        {variant === "compact" ? (
          <Button className="h-10 px-4">
            <MessageSquare className="size-4" /> <span className="max-sm:sr-only">Speak to Knight Frank</span>
          </Button>
        ) : variant === "primary" ? (
          <Button size="lg" className="w-full px-4">
            <MessageSquare className="size-4" /> Speak to Knight Frank
          </Button>
        ) : (
          <Button
            size="lg"
            variant="outline"
            className="w-full border-white/30 bg-transparent px-4 text-white hover:bg-white/10 hover:text-white"
          >
            <MessageSquare className="size-4" /> Speak to Knight Frank
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="rounded-panel sm:max-w-md">
        {state?.ok ? (
          <div className="flex flex-col items-center py-4 text-center">
            <CheckCircle2 className="size-10 text-ink" />
            <DialogTitle className="mt-4 font-heading text-xl text-ink">
              Enquiry sent
            </DialogTitle>
            <DialogDescription className="mt-2">
              <strong className="text-foreground">{state.advisor.name}</strong>
              {state.advisor.title && <>, {state.advisor.title},</>} will contact you
              within one business day.
            </DialogDescription>
            {state.advisor.phone && (
              <p className="mt-3 text-sm text-muted-foreground">
                Direct line: <span className="text-foreground">{state.advisor.phone}</span>
              </p>
            )}
            <p className="mt-4 rounded bg-warm-2 px-2.5 py-1 font-mono text-xs text-ink">
              Reference {state.reference}
            </p>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="font-heading text-xl text-ink">
                Speak to Knight Frank
              </DialogTitle>
              <DialogDescription>
                About <span className="text-foreground">{propertyName}</span>.{" "}
                {advisorName ? `Sent to ${advisorName}, your advisor.` : ""}
              </DialogDescription>
            </DialogHeader>
            <form action={formAction} className="space-y-4">
              <fieldset className="grid grid-cols-2 gap-2">
                <legend className="mb-2 text-sm font-medium">What would you like to discuss?</legend>
                {TOPICS.map((t) => (
                  <label
                    key={t.id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm has-checked:border-ink has-checked:bg-ink/[0.04]"
                  >
                    <input type="checkbox" name="topic" value={t.id} className="size-4 accent-crimson" />
                    {t.label}
                  </label>
                ))}
              </fieldset>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium">Message (optional)</span>
                <textarea
                  name="message"
                  rows={3}
                  maxLength={2000}
                  placeholder="e.g. Is the vendor open to a portfolio deal?"
                  className="w-full resize-none rounded-lg border border-line bg-white px-3 py-2 text-sm placeholder:text-muted-foreground/60 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-crimson"
                />
              </label>
              {state && !state.ok && (
                <p className="text-sm text-destructive" role="status">
                  {state.error}
                </p>
              )}
              <Button
                type="submit"
                size="lg"
                disabled={pending}
                className="w-full px-4"
              >
                {pending && <Loader2 className="size-4 animate-spin" />}
                Send enquiry
              </Button>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
