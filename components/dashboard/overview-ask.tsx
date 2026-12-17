"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import { useState } from "react";
import { useAssistant } from "@/components/assistant/assistant-panel";

/**
 * "Ask Capital Access" on the Overview: the same AI assistant as the header
 * bar. Sending opens the assistant panel, which then opens the matching results.
 */
export function OverviewAsk({ userId }: { userId: string }) {
  const chat = useAssistant(userId);
  const [q, setQ] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!q.trim()) return;
        void chat.ask(q);
        setQ("");
      }}
      className="flex items-center gap-2 rounded-lg border border-[#cccfc9] bg-white p-1.5 pl-4 focus-within:border-ink"
    >
      <span className="hidden shrink-0 items-center gap-2 text-sm font-semibold text-ink sm:flex">
        <Sparkles aria-hidden className="size-4 text-crimson" /> Ask Capital Access
      </span>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Ask about opportunities"
        placeholder="Show me European logistics above 6.5% yield"
        className="h-10 min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted-foreground/70 sm:border-l sm:border-line sm:pl-4"
      />
      <button
        type="submit"
        aria-label="Ask"
        disabled={chat.pending}
        className="flex size-10 shrink-0 items-center justify-center rounded-md bg-crimson text-white transition-colors hover:bg-crimson-dark disabled:opacity-60"
      >
        <ArrowRight className="size-4" />
      </button>
    </form>
  );
}
