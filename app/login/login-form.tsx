"use client";

import { ArrowRight, Eye, EyeOff, Loader2, Lock } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROLE_LABEL } from "@/lib/roles";
import type { Role } from "@/lib/types";
import { login } from "./actions";

type DemoAccount = {
  email: string;
  name: string;
  role: Role;
  organisation: string;
};

export function LoginForm({ demoAccounts }: { demoAccounts: DemoAccount[] }) {
  const [state, formAction, pending] = useActionState(login, undefined);
  const [showPassword, setShowPassword] = useState(false);
  const [showSso, setShowSso] = useState(false);

  return (
    <form action={formAction} className="space-y-8">
      <div className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            placeholder="name@company.com"
            defaultValue={state?.email}
            required
            className="h-11 rounded-md px-3"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              className="h-11 rounded-md px-3 pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>

        {state?.error && (
          <p role="alert" className="text-sm text-destructive">
            {state.error}
          </p>
        )}

        <Button
          type="submit"
          disabled={pending}
          className="h-11 w-full rounded-md text-sm"
        >
          {pending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <>
              Sign in <ArrowRight className="size-4" />
            </>
          )}
        </Button>

        <div className="text-center text-sm">
          <button
            type="button"
            onClick={() => setShowSso((v) => !v)}
            className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Knight Frank staff? Sign in with SSO
          </button>
          {showSso && (
            <p className="mt-3 rounded-md bg-secondary px-4 py-3 text-left text-xs leading-relaxed text-secondary-foreground">
              In production, Knight Frank staff sign in with their corporate
              Microsoft account (single sign-on). Their role comes from the company
              directory. For this prototype, use the advisor or admin demo account
              below.
            </p>
          )}
        </div>
      </div>

      {/* Demo accounts: prototype only. formNoValidate lets these submit with empty fields. */}
      <div className="border-t pt-6">
        <p className="mb-3 text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
          Demo accounts · one click
        </p>
        <div className="grid gap-2">
          {demoAccounts.map((a) => (
            <button
              key={a.email}
              type="submit"
              name="demo"
              value={a.email}
              formNoValidate
              disabled={pending}
              className="group flex items-center justify-between rounded-md border px-3.5 py-2.5 text-left transition-colors hover:border-brand-navy/40 hover:bg-secondary disabled:opacity-60"
            >
              <span>
                <span className="block text-sm font-medium text-foreground">
                  {a.name}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {a.role === "investor" ? a.organisation : ROLE_LABEL[a.role]} ·{" "}
                  {a.email}
                </span>
              </span>
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground group-hover:text-brand-navy">
                {a.role === "investor" ? "Investor" : a.role}
              </span>
            </button>
          ))}
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Lock className="size-3" /> Password for all demo accounts:{" "}
          <code className="font-mono">demo123</code>
        </p>
      </div>
    </form>
  );
}
