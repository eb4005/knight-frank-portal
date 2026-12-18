"use client";

import { CalendarClock, CheckCircle2, Loader2, MessageSquare } from "lucide-react";
import { useActionState, useState } from "react";
import { MeetingRequestForm } from "@/components/meetings/meeting-forms";
import { cn } from "@/lib/utils";
import type { EnquiryState } from "@/lib/enquiries";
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
  meeting,
  label = "Speak to Knight Frank",
}: {
  action: (prev: EnquiryState, form: FormData) => Promise<EnquiryState>;
  propertyName: string;
  advisorName?: string;
  /** "outline" is for dark backgrounds (the navy advisor card); "compact" for the sticky bar. */
  variant?: "primary" | "outline" | "compact";
  /** When set, the window also offers "Schedule a meeting" (investor with an advisor, unlocked deal). */
  meeting?: { advisorName: string; propertyId?: string };
  /** Text of the primary button. */
  label?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [mode, setMode] = useState<"message" | "meeting">("message");
  const [booked, setBooked] = useState(false);

  return (
    <Dialog onOpenChange={(o) => o && (setMode("message"), setBooked(false))}>
      <DialogTrigger asChild>
        {variant === "compact" ? (
          <Button className="h-10 px-4">
            <MessageSquare className="size-4" /> <span className="max-sm:sr-only">Speak to Knight Frank</span>
          </Button>
        ) : variant === "primary" ? (
          <Button size="lg" className="w-full px-4">
            <MessageSquare className="size-4" /> {label}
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
        {booked && meeting ? (
          <div data-meeting-sent className="flex flex-col items-center py-4 text-center">
            <CalendarClock className="size-10 text-ink" />
            <DialogTitle className="mt-4 font-heading text-xl text-ink">Meeting requested</DialogTitle>
            <DialogDescription className="mt-2">
              <strong className="text-foreground">{meeting.advisorName}</strong> will accept it or suggest another
              time. You&rsquo;ll find it under My meetings.
            </DialogDescription>
          </div>
        ) : state?.ok ? (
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
            {meeting && (
              <div role="tablist" aria-label="How to get in touch" className="grid grid-cols-2 rounded-lg bg-warm-2 p-1 text-sm">
                {([["message", "Send a message", MessageSquare], ["meeting", "Schedule a meeting", CalendarClock]] as const).map(([id, text, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={mode === id}
                    onClick={() => setMode(id)}
                    className={cn("flex items-center justify-center gap-1.5 rounded-md py-2", mode === id ? "bg-white font-medium text-ink shadow-sm" : "text-muted-foreground hover:text-ink")}
                  >
                    <Icon className="size-4" aria-hidden /> {text}
                  </button>
                ))}
              </div>
            )}
            {meeting && mode === "meeting" ? (
              <MeetingRequestForm advisorName={meeting.advisorName} propertyId={meeting.propertyId} onDone={() => setBooked(true)} />
            ) : (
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
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
