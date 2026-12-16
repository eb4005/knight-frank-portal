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
- **Database:** none for the core build. Properties are stored in a JSON file in the repo, and per-user state in the browser. A small hosted DB is to be added only for the cross-user staff features (see CLAUDE.md).
