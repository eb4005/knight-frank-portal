"use client";

import { ChevronDown, Eye, EyeOff, Loader2 } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { clearChats } from "@/components/assistant/assistant-panel";
import { Button } from "@/components/ui/button";
import type { DemoAccount } from "@/lib/users";
import { cn } from "@/lib/utils";
import { login } from "./actions";

/** What "Forgot password?", SSO and "Request access" do in production. */
const HELP = {
  forgot:
    "In production you'd get a reset link by email, and staff reset through Knight Frank's identity provider. For this prototype, every demo account uses the password demo123.",
  sso: "In production, Knight Frank staff sign in with their corporate Microsoft account (single sign-on), and their role comes from the company directory. For this prototype, use the advisor or admin demo account.",
  access:
    "Access is by invitation. In production, a prospective investor's request goes to the Capital Markets team for KYC checks before an account is created.",
} as const;

const ROLE_TAG = {
  investor: { label: "Investor", className: "bg-warm text-ink" },
  advisor: { label: "Advisor", className: "bg-ink text-white" },
  admin: { label: "Admin", className: "border border-crimson bg-white text-crimson" },
} as const;

const fieldClass =
  "mt-1.5 block h-12 w-full rounded-lg border border-[#cccfc9] bg-white px-3.5 text-[15px] text-ink outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-ink focus-visible:ring-2 focus-visible:ring-crimson/30";

const linkClass = "border-b border-crimson pb-0.5 text-ink transition-colors hover:text-crimson";

export function LoginForm({ demoAccounts }: { demoAccounts: DemoAccount[] }) {
  const [state, formAction, pending] = useActionState(login, undefined);
  // A new sign-in starts with an empty assistant chat (it isn't carried over from the last person).
  useEffect(clearChats, []);
  const [showPassword, setShowPassword] = useState(false);
  const [help, setHelp] = useState<keyof typeof HELP | null>(null);
  const toggleHelp = (k: keyof typeof HELP) => setHelp((h) => (h === k ? null : k));

  return (
    <form action={formAction}>
      <div className="space-y-4">
        <div>
          <label htmlFor="email" className="block text-[13px] text-ink">
            Email address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            placeholder="name@company.com"
            defaultValue={state?.email}
            required
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="password" className="block text-[13px] text-ink">
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              className={cn(fieldClass, "pr-11")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-ink"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>
      </div>

      <div className="my-4 flex items-center justify-between gap-3 text-[13px]">
        <label className="flex cursor-pointer items-center gap-2 text-muted-foreground">
          <input type="checkbox" name="remember" defaultChecked className="size-4 accent-ink" />
          Keep me signed in
        </label>
        <button type="button" onClick={() => toggleHelp("forgot")} className={linkClass}>
          Forgot password?
        </button>
      </div>

      {state?.error && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {state.error}
        </p>
      )}

      <Button type="submit" disabled={pending} className="h-12 w-full text-[15px]">
        {pending ? <Loader2 className="size-4 animate-spin" /> : "Sign in →"}
      </Button>

      <div className="mt-4 flex justify-between text-[13px]">
        <button type="button" onClick={() => toggleHelp("sso")} className={linkClass}>
          Staff SSO
        </button>
        <button type="button" onClick={() => toggleHelp("access")} className={linkClass}>
          Request access
        </button>
      </div>
      {help && (
        <p role="status" className="mt-3 rounded-lg bg-warm-2 px-4 py-3 text-xs leading-relaxed text-ink">
          {HELP[help]}
        </p>
      )}

      {/* Demo accounts: prototype only, folded away. formNoValidate lets these submit with empty fields. */}
      {demoAccounts.length > 0 && (
        <details className="group mt-6 border-t border-line pt-4">
          <summary className="flex cursor-pointer list-none items-center justify-between rounded py-1 text-[11px] font-semibold uppercase tracking-[0.13em] text-muted-foreground transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-crimson [&::-webkit-details-marker]:hidden">
            Demo accounts
            <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <div className="mt-1 max-h-[232px] overflow-y-auto">
            {demoAccounts.map((a) => {
              const tag = ROLE_TAG[a.role];
              const initials = a.name.split(" ").map((n) => n[0]).slice(0, 2).join("");
              return (
                <button
                  key={a.email}
                  type="submit"
                  name="demo"
                  value={a.email}
                  formNoValidate
                  disabled={pending}
                  className="group/acc flex w-full items-center gap-3 border-b border-line py-2.5 text-left last:border-0 disabled:opacity-60"
                >
                  <span
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                      a.role === "investor" ? "bg-warm text-ink" : a.role === "advisor" ? "bg-ink text-white" : "border border-crimson text-crimson",
                    )}
                  >
                    {initials}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium text-ink transition-colors group-hover/acc:text-crimson">
                      {a.name}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">{a.detail}</span>
                  </span>
                  <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em]", tag.className)}>
                    {tag.label}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">One click signs in. Password for all: demo123</p>
        </details>
      )}
    </form>
  );
}
