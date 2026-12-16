# Project notes

Running log of decisions, AI tool usage and hours, used for the technical note.

## Session log
| Date | Hours | What was done | AI tools used |
|---|---|---|---|
| 2026-12-16 | (fill in) | Read brief, planned approach, decided roles and demo logins, created repo | Claude Code (planning, brief analysis) |

## Decisions
- **Demo logins:** `user1–3@demo.com` (investors), `advisor@demo.com`, `admin@demo.com`; password `demo123`.
- **Roles:** Investor, Advisor, Admin. Advisor and Admin share one staff area; only Admin manages properties.
- **Stack (Phase 1):** Next.js 16.5 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4, shadcn/ui (Radix base), Lucide icons.
- **Branding is provisional:** navy `#0b1f3a`, Knight Frank-style red accent `#e4002b`, and warm stone `#f5f3ef`, all as CSS tokens in `app/globals.css`. Fonts: Inter (UI) and Source Serif 4 (headings) as free stand-ins. The logo is a text placeholder in `components/brand/wordmark.tsx`. All of these get swapped when brand examples arrive.
- **Light theme only:** the investor-facing product has no dark mode, to keep the scope tight.
- **Animation and 3D:** kept minimal by choice. Subtle fades and hovers only; the globe is optional, after the core works. Reason: the audience is institutional and the brief says "modern, not gimmicky".
- **Login:** one shared page; the role is stored on the account, not inferred from the email; signed cookie; role-based redirect and server-side route protection. Production plan: invite-only investors with MFA, and staff via Knight Frank SSO.
- **Auth implementation (Phase 3a):** demo users in `data/users.json` with **scrypt-hashed** passwords (Node built-in, unique salt per user). Login is a server action; on success it sets an **httpOnly signed JWT cookie** (`jose`, HS256, 8h, `AUTH_SECRET`). The same error message covers an unknown email and a wrong password. Two layers of protection: `proxy.ts` (Next 16's renamed middleware) redirects before rendering, and `requireUser(roles)` re-checks inside every page. One-click demo buttons submit through the same verified path.
- **Next.js Cache Components turned off:** the scaffold enabled it, but every page here is per-user, so the classic dynamic rendering is simpler to build and explain.
- **Testing:** an end-to-end browser test (Playwright driving local Edge) covered wrong password, typed login, demo buttons for all roles, an investor blocked from /staff, sign-out, and protected routes after sign-out. All pass.
- **Database:** none for the core build. Properties are stored in a JSON file in the repo, and per-user state in the browser. A small hosted DB is to be added only for the cross-user staff features (see CLAUDE.md).
