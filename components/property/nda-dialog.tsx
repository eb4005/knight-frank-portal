"use client";

import { FileSignature, Loader2 } from "lucide-react";
import { startTransition, useActionState, useState } from "react";
import type { NdaState } from "@/app/property/[id]/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

/**
 * NDA review and e-signature. On success the server records the NDA and the
 * page reloads with the full details (auto-approved in the demo).
 */
export function NdaDialog({
  action,
  investorName,
  organisation,
}: {
  action: (prev: NdaState, form: FormData) => Promise<NdaState>;
  investorName: string;
  organisation: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  // Controlled fields, submitted from onSubmit rather than <form action>: React
  // resets an action form after each submit, which would wipe the investor's
  // input when the server asks them to correct something.
  const [agree, setAgree] = useState(false);
  const [signature, setSignature] = useState("");

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="lg" className="w-full bg-brand-navy px-4 text-white hover:bg-brand-navy/90">
          <FileSignature className="size-4" /> Review and sign NDA
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl text-brand-navy">
            Non-disclosure agreement
          </DialogTitle>
          <DialogDescription>
            Sample terms for the prototype. In production this is Knight Frank&apos;s
            standard NDA for the opportunity.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-52 space-y-2.5 overflow-y-auto rounded-md border bg-brand-stone/50 p-4 text-xs leading-relaxed text-foreground/80">
          <p>
            <strong>{organisation}</strong> (&ldquo;the Recipient&rdquo;) will receive
            confidential information about this opportunity from Knight Frank LLP, acting
            for the vendor.
          </p>
          <p>
            1. The Recipient will keep all information confidential and use it only to
            evaluate a possible purchase.
          </p>
          <p>
            2. Information may be shared only with the Recipient&apos;s directors,
            employees and professional advisers who need it, and who are bound by the
            same obligations.
          </p>
          <p>
            3. The Recipient will not contact the vendor, tenants or property staff except
            through Knight Frank.
          </p>
          <p>
            4. On request, all information will be returned or destroyed. These
            obligations last for two years.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            startTransition(() => formAction(data));
          }}
          className="space-y-4"
        >
          <label className="flex items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              name="agree"
              required
              checked={agree}
              onChange={(e) => setAgree(e.target.checked)}
              className="mt-0.5 size-4 accent-brand-navy"
            />
            <span>
              I agree to these terms on behalf of {organisation}, and I am authorised to
              do so.
            </span>
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Sign by typing your full name</span>
            <input
              name="signature"
              required
              value={signature}
              onChange={(e) => setSignature(e.target.value)}
              autoComplete="off"
              placeholder={investorName}
              className="h-10 w-full rounded-md border bg-white px-3 font-heading text-lg italic text-brand-navy placeholder:font-sans placeholder:text-sm placeholder:not-italic placeholder:text-muted-foreground/60 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-navy"
            />
          </label>
          {state?.error && (
            <p className="text-sm text-brand-red" role="status">
              {state.error}
            </p>
          )}
          <Button
            type="submit"
            size="lg"
            disabled={pending}
            className="w-full bg-brand-navy px-4 text-white hover:bg-brand-navy/90"
          >
            {pending && <Loader2 className="size-4 animate-spin" />}
            Sign and unlock details
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Demo: approved instantly. Your advisor is notified in production.
          </p>
        </form>
      </DialogContent>
    </Dialog>
  );
}
