"use client";

import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import type { DemoAccount } from "@/lib/users";
import { cn } from "@/lib/utils";
import { login } from "./actions";

/** What "Forgot password?", SSO and "Request access" do in production. */
const HELP = {
  forgot:
    "In production you'd get a reset link by email, and staff reset through Knight Frank's identity provider. For this prototype, every demo account uses the password demo123.",
  sso: "In production, Knight Frank staff sign in with their corporate Microsoft account (single sign-on), and their role comes from the company directory. For this prototype, use the advisor or admin demo account below.",
  access:
    "Access is by invitation. In production, a prospective investor's request goes to the Capital Markets team for KYC checks before an account is created.",
} as const;

const ROLE_TAG = {
  investor: { label: "Investor", className: "bg-warm text-ink" },
  advisor: { label: "Advisor", className: "bg-ink text-white" },
  admin: { label: "Admin", className: "border border-crimson bg-white text-crimson" },
} as const;

const fieldClass =
  "w-full border-0 border-b border-border bg-transparent px-0 py-3 text-[15px] text-ink outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-ink";

export function LoginForm({ demoAccounts }: { demoAccounts: DemoAccount[] }) {
  const [state, formAction, pending] = useActionState(login, undefined);
  const [showPassword, setShowPassword] = useState(false);
  const [help, setHelp] = useState<keyof typeof HELP | null>(null);
  const toggleHelp = (k: keyof typeof HELP) => setHelp((h) => (h === k ? null : k));

  return (
    <form action={formAction}>
      <div className="space-y-4">
        <div>
          <label htmlFor="email" className="block text-xs font-medium text-ink">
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
          <label htmlFor="password" className="block text-xs font-medium text-ink">
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              className={cn(fieldClass, "pr-10")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute inset-y-0 right-0 flex w-10 items-center justify-end text-muted-foreground hover:text-ink"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>
      </div>

      <div className="mb-5 mt-4 flex items-center justify-between text-[13px]">
        <label className="flex cursor-pointer items-center gap-2 text-ink">
          <input type="checkbox" name="remember" defaultChecked className="size-4 accent-ink" />
          Keep me signed in
        </label>
        <button
          type="button"
          onClick={() => toggleHelp("forgot")}
          className="border-b border-crimson pb-0.5 font-medium text-ink"
        >
          Forgot password?
        </button>
      </div>

      {state?.error && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {state.error}
        </p>
      )}

      <Button type="submit" disabled={pending} className="h-12 w-full text-sm">
        {pending ? <Loader2 className="size-4 animate-spin" /> : "Sign in"}
      </Button>

      <div className="mt-4 flex justify-between text-xs text-muted-foreground">
        <span>
          Knight Frank staff?{" "}
          <button type="button" onClick={() => toggleHelp("sso")} className="font-medium text-ink underline underline-offset-2">
            SSO
          </button>
        </span>
        <span>
          New investor?{" "}
          <button type="button" onClick={() => toggleHelp("access")} className="font-medium text-ink underline underline-offset-2">
            Request access
          </button>
        </span>
      </div>
      {help && (
        <p role="status" className="mt-3 rounded-lg bg-warm-2 px-4 py-3 text-xs leading-relaxed text-ink">
          {HELP[help]}
        </p>
      )}

      {/* Demo accounts: prototype only. formNoValidate lets these submit with empty fields. */}
      <div className="mt-6 border-t border-line pt-4">
        <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          Reviewer demo accounts
        </p>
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
              className="group flex w-full items-center gap-3 border-b border-line py-2.5 text-left last:border-0 disabled:opacity-60"
            >
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold",
                  a.role === "investor" ? "bg-warm text-ink" : a.role === "advisor" ? "bg-ink text-white" : "border border-crimson text-crimson",
                )}
              >
                {initials}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium text-ink transition-colors group-hover:text-crimson">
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
        <p className="mt-2 text-[11px] text-muted-foreground">One click signs in. Password for all: demo123</p>
      </div>
    </form>
  );
}
