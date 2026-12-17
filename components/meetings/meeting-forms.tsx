"use client";

import { CalendarClock, Loader2 } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import {
  advisorRespondAction,
  cancelMeetingAction,
  investorRespondAction,
  proposeForCallbackAction,
  requestMeetingAction,
  type MeetingState,
} from "@/app/actions/meetings";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { TIME_ZONES } from "@/lib/time";
import { cn } from "@/lib/utils";

// Meeting forms. Times typed here are read on the server in the zone shown
// next to them; the server works out the UTC instant and checks it.

const field = "mt-1 h-10 w-full rounded-[6px] border border-line bg-white px-3 text-sm text-ink outline-none focus-visible:border-ink";
const label = "block text-[13px] text-muted-foreground";
export const BTN = "inline-flex h-9 items-center justify-center gap-1.5 rounded-[5px] border px-3.5 text-[13px] font-medium transition-colors duration-150 disabled:opacity-60";
export const PRIMARY = `${BTN} border-crimson bg-crimson text-white hover:bg-crimson-dark`;
export const OUTLINE = `${BTN} border-[#c9cfc9] bg-white text-ink hover:border-ink`;

function ErrorText({ state }: { state: MeetingState }) {
  return state?.error ? (
    <p role="alert" className="mt-2 text-[13px] text-destructive">
      {state.error}
    </p>
  ) : null;
}

/** Today in the browser, for the date input's minimum. */
const today = () => new Date().toISOString().slice(0, 10);

// ─── Investor: request a meeting ──────────────────────────────────────────────

type MeetingProps = { advisorName: string; propertyId?: string; propertyName?: string };

/** The request form itself: used by the dialog below and by "Speak to Knight Frank". */
export function MeetingRequestForm({ advisorName, propertyId, onDone }: MeetingProps & { onDone: () => void }) {
  const [review, setReview] = useState(false);
  const [state, action, pending] = useActionState(requestMeetingAction, undefined);
  // Start in the browser's own zone when it is one we list (the form only renders once opened, in the browser).
  const [v, setV] = useState(() => {
    const own = typeof window === "undefined" ? "" : Intl.DateTimeFormat().resolvedOptions().timeZone;
    return { date: "", time: "10:00", tz: TIME_ZONES.some((z) => z.id === own) ? own : "Europe/London", duration: "30", topic: "call", message: "" };
  });
  // React to a new result once: finish on success, go back to editing on an error.
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state?.ok) onDone();
    setReview(false);
  }

  const zone = TIME_ZONES.find((z) => z.id === v.tz)?.label ?? v.tz;
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setV((x) => ({ ...x, [k]: e.target.value }));

  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!review) {
          e.preventDefault();
          if ((e.currentTarget as HTMLFormElement).reportValidity()) setReview(true);
        }
      }}
    >
      {propertyId && <input type="hidden" name="propertyId" value={propertyId} />}
      <div className={cn("grid grid-cols-2 gap-3", review && "hidden")}>
        <label className={label}>
          Date
          <input name="date" type="date" required min={today()} value={v.date} onChange={set("date")} className={field} />
        </label>
        <label className={label}>
          Time
          <input name="time" type="time" required step={900} value={v.time} onChange={set("time")} className={field} />
        </label>
        <label className={cn(label, "col-span-2")}>
          Time zone
          <select name="tz" value={v.tz} onChange={set("tz")} className={field}>
            {TIME_ZONES.map((z) => (
              <option key={z.id} value={z.id}>
                {z.label}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Length
          <select name="duration" value={v.duration} onChange={set("duration")} className={field}>
            <option value="30">30 minutes</option>
            <option value="45">45 minutes</option>
            <option value="60">1 hour</option>
          </select>
        </label>
        <label className={label}>
          Type
          <select name="topic" value={v.topic} onChange={set("topic")} className={field}>
            <option value="call">Call</option>
            {propertyId && <option value="viewing">Viewing</option>}
          </select>
        </label>
        <label className={cn(label, "col-span-2")}>
          Message (optional, shared with {advisorName.split(" ")[0]})
          <textarea name="message" rows={2} maxLength={280} value={v.message} onChange={set("message")} className={cn(field, "h-auto py-2")} />
        </label>
      </div>
      {review && (
        <div data-meeting-review className="rounded-[6px] border border-line bg-[#faf9f6] p-4 text-sm text-ink">
          <p className="font-medium">Please check your request</p>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
            <dt className="text-muted-foreground">When</dt>
            <dd>
              {v.date} at {v.time} ({zone} time)
            </dd>
            <dt className="text-muted-foreground">Length</dt>
            <dd>{v.duration} minutes</dd>
            <dt className="text-muted-foreground">Type</dt>
            <dd>{v.topic === "viewing" ? "Viewing" : "Call"}</dd>
            <dt className="text-muted-foreground">With</dt>
            <dd>{advisorName}</dd>
          </dl>
        </div>
      )}
      <ErrorText state={state} />
      <div className="mt-4 flex justify-end gap-2">
        {review && (
          <button type="button" className={OUTLINE} onClick={() => setReview(false)}>
            Change
          </button>
        )}
        <button type="submit" disabled={pending} className={PRIMARY}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : review ? "Send request" : "Review request"}
        </button>
      </div>
    </form>
  );
}

export function RequestMeetingDialog({
  advisorName,
  propertyId,
  propertyName,
  trigger = "Request a meeting",
  className = OUTLINE,
}: MeetingProps & { trigger?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className={className}>
        <CalendarClock className="size-4" aria-hidden /> {trigger}
      </DialogTrigger>
      <DialogContent className="rounded-[10px] sm:max-w-md">
        <DialogTitle className="font-heading text-2xl font-normal">Request a meeting</DialogTitle>
        <DialogDescription className="text-sm">
          With {advisorName}
          {propertyName ? ` about ${propertyName}` : ""}. Nothing is booked until {advisorName.split(" ")[0]} accepts.
        </DialogDescription>
        {open && <MeetingRequestForm advisorName={advisorName} propertyId={propertyId} onDone={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

// ─── Investor: answer a proposal; either side: cancel ─────────────────────────

export function InvestorProposalActions({ id, version }: { id: string; version: number }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<MeetingState>();
  const act = (accept: boolean) => start(async () => setState(await investorRespondAction(id, version, accept)));
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => act(true)} className={PRIMARY}>
          Accept new time
        </button>
        <button type="button" disabled={pending} onClick={() => act(false)} className={OUTLINE}>
          Decline
        </button>
      </div>
      <ErrorText state={state} />
    </div>
  );
}

export function CancelMeetingButton({ investorId, id, version }: { investorId: string; id: string; version: number }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<MeetingState>();
  const [sure, setSure] = useState(false);
  return (
    <div>
      {sure ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] text-ink">Cancel this meeting?</span>
          <button type="button" disabled={pending} className={PRIMARY} onClick={() => start(async () => setState(await cancelMeetingAction(investorId, id, version)))}>
            Yes, cancel
          </button>
          <button type="button" className={OUTLINE} onClick={() => setSure(false)}>
            Keep it
          </button>
        </div>
      ) : (
        <button type="button" className={OUTLINE} onClick={() => setSure(true)}>
          Cancel meeting
        </button>
      )}
      <ErrorText state={state} />
    </div>
  );
}

// ─── Advisor: accept, decline or propose ──────────────────────────────────────

export function AdvisorRequestActions({ investorId, id, version, firstName }: { investorId: string; id: string; version: number; firstName: string }) {
  const [state, action, pending] = useActionState(advisorRespondAction, undefined);
  const [mode, setMode] = useState<"none" | "propose" | "decline">("none");
  return (
    <form action={action} data-advisor-actions>
      <input type="hidden" name="investorId" value={investorId} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      {mode === "propose" && (
        <div className="mb-3 grid max-w-md grid-cols-2 gap-3">
          <label className={label}>
            New date
            <input name="date" type="date" required min={today()} className={field} />
          </label>
          <label className={label}>
            Time (London)
            <input name="time" type="time" required step={900} className={field} />
          </label>
        </div>
      )}
      {mode !== "none" && (
        <label className={cn(label, "mb-3 max-w-md")}>
          Message to {firstName} (optional)
          <input name="message" maxLength={280} className={field} />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {mode === "none" ? (
          <>
            <button type="submit" name="action" value="accept" disabled={pending} className={PRIMARY}>
              Accept
            </button>
            <button type="button" onClick={() => setMode("propose")} className={OUTLINE}>
              Propose new time
            </button>
            <button type="button" onClick={() => setMode("decline")} className={OUTLINE}>
              Decline
            </button>
          </>
        ) : (
          <>
            <button type="submit" name="action" value={mode} disabled={pending} className={PRIMARY}>
              {mode === "propose" ? "Send proposal" : "Decline request"}
            </button>
            <button type="button" onClick={() => setMode("none")} className={OUTLINE}>
              Back
            </button>
          </>
        )}
      </div>
      <ErrorText state={state} />
    </form>
  );
}

/** Advisor: a callback request had no time; propose one. */
export function ProposeForCallback({ investorId, enquiryRef, firstName }: { investorId: string; enquiryRef: string; firstName: string }) {
  const [state, action, pending] = useActionState(proposeForCallbackAction, undefined);
  const [open, setOpen] = useState(false);
  if (state?.ok) return <p className="text-[13px] text-ink">Time proposed. {firstName} can accept or decline it in their portal.</p>;
  if (!open)
    return (
      <button type="button" className={OUTLINE} onClick={() => setOpen(true)}>
        <CalendarClock className="size-4" aria-hidden /> Propose a time
      </button>
    );
  return (
    <form action={action} className="rounded-[6px] border border-line bg-[#faf9f6] p-3">
      <input type="hidden" name="investorId" value={investorId} />
      <input type="hidden" name="ref" value={enquiryRef} />
      <div className="grid grid-cols-3 gap-3">
        <label className={label}>
          Date
          <input name="date" type="date" required min={today()} className={field} />
        </label>
        <label className={label}>
          Time (London)
          <input name="time" type="time" required step={900} className={field} />
        </label>
        <label className={label}>
          Length
          <select name="duration" className={field} defaultValue="30">
            <option value="30">30 min</option>
            <option value="45">45 min</option>
            <option value="60">1 hour</option>
          </select>
        </label>
      </div>
      <label className={cn(label, "mt-3")}>
        Message to {firstName} (optional)
        <input name="message" maxLength={280} className={field} />
      </label>
      <div className="mt-3 flex gap-2">
        <button type="submit" disabled={pending} className={PRIMARY}>
          Send proposal
        </button>
        <button type="button" className={OUTLINE} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
      <ErrorText state={state} />
    </form>
  );
}
