"use client";

import { Check, Share2 } from "lucide-react";
import { useState } from "react";

/** "Share": copies the page address (colleagues still need their own login to open it). */
export function ShareButton() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.href);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          /* clipboard blocked: nothing to do */
        }
      }}
      className="inline-flex h-9 items-center gap-2 text-[14px] font-medium text-ink transition-colors duration-150 hover:text-crimson focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson"
    >
      {copied ? <Check aria-hidden className="size-4 text-crimson" /> : <Share2 aria-hidden className="size-4 text-crimson" />}
      <span aria-live="polite">{copied ? "Link copied" : "Share"}</span>
    </button>
  );
}
