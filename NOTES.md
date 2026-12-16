# Project notes

Running log of decisions, AI tool usage and hours, used for the technical note.

## Session log
| Date | Hours | What was done | AI tools used |
|---|---|---|---|
| 2026-12-16 | (fill in) | Read brief, planned approach, decided roles and demo logins, created repo | Claude Code (planning, brief analysis) |

## Decisions
- **Demo logins:** `user1–3@demo.com` (investors), `advisor@demo.com`, `admin@demo.com`; password `demo123`.
- **Roles:** Investor, Advisor, Admin. Advisor and Admin share one staff area; only Admin manages properties.
- **Database:** none for the core build. Properties are stored in a JSON file in the repo, and per-user state in the browser. A small hosted DB is to be added only for the cross-user staff features (see CLAUDE.md).
