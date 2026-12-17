"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { removeAddedListing, setListingConfidential, setListingStatus } from "@/app/staff/properties/actions";
import type { Property } from "@/lib/types";

/** Status and confidentiality of one listing, saved as soon as they change. */
export function ListingControls({
  id,
  name,
  status,
  confidential,
  added,
}: {
  id: string;
  name: string;
  status: Property["status"];
  confidential: boolean;
  added: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  // Shown at once; the server's answer re-renders this row (the parent keys it by these values).
  const [shownStatus, setShownStatus] = useState(status);
  const [shownConfidential, setShownConfidential] = useState(confidential);
  const run = (fn: () => Promise<{ error?: string } | { ok: boolean } | void>) =>
    start(async () => {
      const res = await fn();
      setError(res && "error" in res ? res.error : undefined);
    });

  return (
    <div className="flex flex-wrap items-center justify-end gap-3" aria-busy={pending}>
      <label className="sr-only" htmlFor={`status-${id}`}>
        Status of {name}
      </label>
      <select
        id={`status-${id}`}
        value={shownStatus}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value as Property["status"];
          setShownStatus(next);
          run(() => setListingStatus(id, next));
        }}
        className="h-8 rounded-lg border bg-white px-2 text-xs text-ink outline-none focus-visible:border-ink"
      >
        <option value="active">Active</option>
        <option value="under-offer">Under offer</option>
        <option value="archived">Archived</option>
      </select>
      <label className="flex items-center gap-1.5 text-xs text-ink">
        <input
          type="checkbox"
          checked={shownConfidential}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.checked;
            setShownConfidential(next);
            run(() => setListingConfidential(id, next));
          }}
          className="size-4 accent-crimson"
        />
        Off-market
      </label>
      {added && (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (confirm(`Remove ${name}? This can't be undone.`)) run(() => removeAddedListing(id));
          }}
          className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-warm hover:text-crimson"
          aria-label={`Remove ${name}`}
        >
          <Trash2 className="size-4" />
        </button>
      )}
      {error && (
        <p role="alert" className="w-full text-right text-xs text-crimson">
          {error}
        </p>
      )}
    </div>
  );
}
