# CLAUDE.md: Knight Frank Global Investment Portal (Prototype)

@AGENTS.md

This file is the project brief for Claude Code. Read it fully before doing anything. It captures every decision already agreed. When something here conflicts with a new instruction from Edwin, follow Edwin and update this file.

---

## 1. What we are building

A **working prototype of a global real estate investment portal** for **Knight Frank**, built as an AI Intern technical challenge.

Knight Frank advises large investors who buy and sell **commercial property** (offices, logistics warehouses, data centres, malls, hotels, mixed use, care homes, schools). Today these opportunities are shared through advisors, email and PDF brochures. Knight Frank wants a **private, login-only website** where selected clients can browse every Knight Frank investment opportunity worldwide, search and filter them, ask an AI assistant about them, and request more information.

**What the assessors judge:** how Edwin thinks, prioritises, designs and uses AI; product quality and polish; Knight Frank branding; and **how quickly** he gets from brief to a strong working prototype. Time taken is part of the assessment. Prioritise intelligently; do not over-engineer.

**Deadline:** within 7 calendar days of receiving the brief. Target: present by day 5 or 6.

---

## 2. Who the users are

**Primary users: professional investors, not home buyers.** Institutional investors (pension funds, insurers), sovereign wealth funds, private equity, REITs, family offices, developers, high-net-worth investors.

They care about:
- **Numbers first:** price, net income, yield. Data, not marketing copy.
- **Speed:** find relevant deals fast.
- **Confidentiality:** NDAs before full details and documents.
- **Trust:** it must feel like a premium institutional investment platform, never a residential listings site.

**Secondary users: Knight Frank staff.** Advisors (see client activity and enquiries, approve NDAs) and admins (add and manage properties).

---

## 3. Demo users and roles


Demo credentials are acceptable; production auth is NOT required. Show the demo logins on the login page so assessors can try them. All names and companies are **fictional**.

| User | Role | Mandate (preferences) |
|---|---|---|
Credential pattern (decided by Edwin): `userN@demo.com` for investors, `advisor@demo.com` and `admin@demo.com` for staff. Password `demo123` for all.

| Login | Persona (fictional) | Role | Mandate (preferences) |
|---|---|---|---|
| `user1@demo.com` | Sarah Al Mansoori, Gulf family office | investor | Europe; Industrial & Logistics; €50–200m; yield ≥ 6% |
| `user2@demo.com` | James Whitfield, UK pension fund | investor | UK; Offices; freehold only; long-term income |
| `user3@demo.com` | Wei Chen, Asian private equity | investor | Asia and Australia; Hotels; higher yield |
| `advisor@demo.com` | Knight Frank relationship manager | advisor | Assigned to user1–3 |
| `admin@demo.com` | Knight Frank platform admin | admin | n/a |

### Role permissions
| Feature | Investor | Advisor | Admin |
|---|:---:|:---:|:---:|
| Browse, search, filter, AI assistant | yes | yes | yes |
| Public property summaries | yes | yes | yes |
| Confidential details + IM | only after NDA | yes | yes |
| Shortlist, compare, recommendations | yes | no | no |
| Client activity + enquiries (own clients) | no | yes | yes (all) |
| Approve NDA requests | no | yes | yes |
| Add / edit / archive properties, upload IM | no | no | yes |

Advisor and Admin share one staff area; the admin sees an extra "Manage properties" section. In production these would also have SSO/MFA and audit logging. Say so in the technical note.

### Confidential listings
- Some properties are flagged `confidential`. Investors without an NDA see a **locked card**: region, asset class, price range only, with a padlock.
- "Request access / Sign NDA" opens a simple NDA acceptance screen. In the demo it is auto-approved (staff can also approve). After that, the full details and the IM unlock.
- The AI assistant must **never reveal confidential details** to an investor without an NDA.

---

## 4. Features, in priority order

### Must have (the brief's core)
1. **Login page:** Knight Frank branding, email + password, login button, institutional design.
2. **First-login mandate onboarding:** three quick questions (regions, asset classes, deal size + target yield), saved to the user's profile and used for recommendations. Skippable.
3. **Global landing page:** choose one of 8 regions: **Asia, Australia, Europe, UK, USA, Africa, Middle East, Rest of the World**. Since 2026-12-17 this is the **"Panorama" Overview** (Edwin's approved design): a wide photo per region with a "Global markets" directory and live counts on the right of the photo; no globe (see section 7). Plus mandate matches, favourites and recently viewed.
4. **Asset classes:** All Assets; Industrial, Logistics & Data Centres; Retail (Units, Malls & Retail Parks); Offices; Hotels; Mixed Use; Other / Miscellaneous (care homes, education, specialist).
5. **Property listing portal:** visual, concise cards (thumbnail, name, city/country, asset class, GLA/NLA, net income, **yield**, **asking price**, tenure, short description). Easy to scan, not text-heavy.
6. **Frictionless navigation (KEY requirement):** from inside the portal the investor can switch region, country, asset class and filters without returning to the homepage. Example: Middle East logistics → Europe hotels in one step. Use a sticky filter bar and URL query params as the single source of truth for filter state.
7. **Search + filters:** region, country, city, asset class, min/max price, min/max yield, tenure (freehold/leasehold), min income, size, confidentiality (`access=open|nda|signed`, 2026-12-18). Active filters shown as removable chips. Results update instantly.
8. **AI conversational assistant** (see section 6).
9. **Property detail page:** images, name + location, asset class, investment summary, size, net income, asking price, yield, tenure, key investment highlights, location map. Buttons: Save, Download IM, Request NDA, Speak to Knight Frank.
10. **Responsive:** desktop first; usable on tablet and mobile.

### Should have
11. Compare properties side by side (price, yield, income, size, geography, asset class, tenure).
12. Favourites (renamed from "Shortlist" on 2026-12-17; page `/favourites`, `/shortlist` redirects).
13. Recently viewed.
14. Map view (toggle list / card / map).
15. Recommended for you (from mandate, saved, viewed).
16. Working user journeys for **Download IM** (sample PDF), **Request NDA**, **Speak to Knight Frank** (enquiry form → confirmation naming the advisor).

### Nice to have
17. Staff view: client activity feed ("Sarah viewed X 3 times, signed NDA, downloaded IM, sent enquiry") and enquiries list.
18. Admin "Add property": form + **upload an IM/brochure PDF and let AI pre-fill the fields** (name, size, income, yield, highlights) for staff to review, mark confidential, then publish.
19. Investor profile page: mandate, shortlist, NDAs, activity (preview of the long-term vision).

---

## 5. Investor journey (this is also the demo script)

1. Sarah logs in → recognised as investor.
2. First visit: mandate onboarding (Europe, Logistics, €50–200m, 6%+).
3. Overview: panoramic market directory (hover previews a region, click opens it), mandate matches, favourites.
4. Clicks Europe → portal opens filtered to Europe.
5. Picks Industrial, Logistics & Data Centres.
6. Browses cards; some are locked (confidential).
7. Filters: yield ≥ 6%, freehold → results update instantly.
8. Asks AI: "Show me the three highest-yielding ones under €150m" → filters update, grid shows 3, AI summarises. "Compare them" → compare view opens.
9. Opens a property detail page.
10. Unlocks a confidential deal via NDA → downloads IM.
11. Saves two to favourites; sends an enquiry → confirmation names her advisor.
12. Switches to Middle East → Hotels from the same portal, with no restart.
13. Returns another day: Recently viewed, Favourites, new recommendations.
14. Staff login: sees Sarah's activity and enquiry; adds a property (AI pre-fill from PDF).

Personalisation point: everyone sees the **same facts** from the same dataset; personalisation changes recommendations, default view, the AI's "fits your mandate" notes, and access to confidential deals.

---

## 6. AI assistant design (most important differentiator)

The assistant is an **analyst, not a chatbot that invents answers**.

1. User types a natural-language request.
2. Server route calls the LLM with **function calling / structured output** to turn it into a filter object, e.g.
   `{ region: "Europe", assetClass: "industrial", priceMin: 50000000, priceMax: 150000000, currency: "EUR", yieldMin: 6, tenure: "freehold", sort: "yield_desc", limit: 3 }`
3. App code applies the filters to the dataset and **updates the main portal UI** (filters, chips and grid stay in sync).
4. LLM writes a short summary **using only the returned rows** (pass them in). Never invent properties or numbers.

Tools/functions to expose:
- `search_properties(filters)`: updates the portal.
- `compare_properties(ids | criteria)`: opens the compare view.
- `get_property(id)`: details for follow-up questions.
- Supports follow-ups that refine the previous filters ("now only freehold", "why is this yield higher?").
- Adds mandate context: "2 of these fit your mandate".

Rules:
- Respect roles and NDAs; never leak confidential details.
- Handle currencies: store prices with currency + a normalised base value (USD) for filtering; display in original currency (optionally with conversion). Use fixed demo FX rates, documented.
- **Structure (Edwin, 2026-12-18): custom TypeScript pipeline in `lib/assistant/`, no LangGraph.** The app writes counts, figures and rankings; AI text is shown only if `grounding.ts` confirms every claim. Anything that sends or changes something needs an explicit "yes" to the assistant's last question; it never signs NDAs. Tests never call the real AI (`npm run test:live` does: ask first).
- **Fallback:** if the AI API fails or no key is set, a deterministic keyword/regex parser handles common queries (region, asset class, yield above X, price below Y, freehold). The live demo must never depend on a single API call.
- Model API key lives only in a server env var, never in client code.

Example queries that must work:
- "Show me all logistics assets in Europe yielding above 6.5%."
- "What hotels are available in the Middle East below AED 500 million?"
- "Compare the three highest-yielding office assets in the UK."
- "Show me income-producing logistics investments in Europe between €50m and €150m, above 6%, excluding leasehold."

---

## 7. Design direction

Brief keywords: **clean, sophisticated, visual, modern (not gimmicky), concise, intuitive, international, premium, branded.** It should feel like a premium institutional investment platform, closer to Bloomberg / private banking than a property portal.

- **"Capital Access" design (adopted 2026-12-16, from Knight Frank's logo and Edwin's mockup):** charcoal `#202320`, crimson `#D0103A` (hover `#B00D31`), warm greys `#EFEFEB`/`#F7F7F4`, lines `#E6E6E1`. Crimson only for primary buttons, links, active states, region markers and the NDA lock; figures stay charcoal. Source Serif 4 (400) headings, Inter body, tabular numbers. Corners 8px on controls, 16px on panels/cards. Real logo in `components/brand/logo.tsx`. Footer: "Prototype built for Knight Frank technical assessment · Listings outside the UK are illustrative".
- **Edwin's rule: keep it simple.** Professional, user-friendly and polished, but **minimal animation and 3D**: only gentle fades and hover states (under 0.3s, never blocking). (The globe was later dropped for the Panorama design, 2026-12-17.)
- **Login:** one shared login page for all roles. The role is stored on the user record (never inferred from the email). A signed session cookie carries the user id and role; server-side checks protect every route; after login, users are redirected by role (investor → landing, advisor/admin → staff dashboard). Add one-click demo account buttons and a "Knight Frank staff sign in (SSO)" link showing the production journey.
- Generous white space, disciplined grid, data-first cards (yield, price and income large; text minimal).
- **Panorama design (adopted 2026-12-17, replaces the globe):** sign-in on a full-screen London photo with a white card on the right (435px, 26px radius; demo accounts in a collapsed "Demo accounts" disclosure, `KF_DEMO_MODE=off` hides them). Overview: one wide photo per region (`public/images/capital-access`, mapped by name in `lib/region-images.ts`), "Global markets" overlaid on the right of the photo, 420ms crossfade, reduced motion respected, asset-class menu applies to counts and links. Photos are illustrative AI-generated scenes, labelled as such. No globe anywhere; `globe.gl` removed.
- **Property page (2026-12-17, Edwin's request):** laid out like Knight Frank's own property pages (photos left, title/price/facts and the advisor cards right, key-figure row, grey "about" band, highlights, "Additional information" accordion, full-width colour map, slim sticky bar on scroll). The mandate, advisor and documents cards keep their look.
- **Maps are in colour with English place names** (Edwin): Esri World Street Map tiles on both maps.
- **Opportunities (2026-12-17, "Capital Access Final"):** a Filters button before Cards / List / Map, dark green #103b2e for the open filters and the active view. The filter sidebar is ivory #faf9f6 with a red bar on the selected row and slides in 280ms. Portal cards are the immersive photo-caption style with dark-green serif figures (`components/portal/opportunity-card.tsx`). The Overview has a gentle scroll reveal (`components/reveal.tsx`, never on maps). The map view stays as it is.
- Inside the portal: a compact region switcher in the filter bar.
- **Documents, admin overview, profiles (2026-12-18):** generated PDFs share one look (`lib/pdf-brand.ts`: red logo, "Capital Access", page numbers). The admin overview is separate from the advisor dashboard. `/profile` for every role, `/enquiries` for investors, `/staff/access` (view only) for admins. Edwin decided: no invitations and no database in this version.
- Subtle motion elsewhere (Framer Motion): fades, layout transitions. Respect `prefers-reduced-motion`.
- **No "Sample data" labels on cards, photos or pages (Edwin, 2026-12-17).** Fictional listings are disclosed once, in the footer ("Listings outside the UK are illustrative"), on the property page footnote and on Research; stock photos stay marked "illustrative".

---

## 8. Tech stack

| Part | Choice |
|---|---|
| Framework | **Next.js (App Router) + TypeScript** |
| Styling | **Tailwind CSS + shadcn/ui**, Lucide icons |
| Animation | **Framer Motion** |
| Map view | Leaflet + OpenStreetMap tiles: property page map, and the portal's Cards / List / Map switch (`?view=`) |
| Data | Real KF UK listings (Private Office tracker, Oct 2024) → `scripts/import-kf-tracker.mjs` → `data/kf-properties.json`; fictional listings for the other regions → `data/sample-properties.json`. Both served by `lib/properties.ts` |
| AI | **Claude Sonnet 5.5, low effort** (Edwin, 2026-12-18; official `@anthropic-ai/sdk`, key `ANTHROPIC_API_KEY`, optional `ANTHROPIC_MODEL`) via `app/api/assistant/route.ts`; the only AI client is `lib/assistant/llm.ts`. Groq was used until then. Built-in keyword fallback when no key or the API fails |
| Auth | Signed session cookie (jose) + `proxy.ts` and server-side role checks; demo users in `data/users.json` |
| Staff data | Activity, enquiries, staff reviews and admin listing changes in signed httpOnly cookies (`lib/signed-cookie.ts`); prototype only, one database later. PDF text via `unpdf` |
| State | URL query params for filters; local storage (wrapped in try/catch) for favourites (code name `shortlist`, key `kf_shortlist_<user>`) and recently viewed; **signed httpOnly cookies per user for NDA status and the edited mandate** (so the server can trust them; see NOTES.md) |
| Hosting | **Vercel**, code on **GitHub** |

Suggested structure:
```
app/
  (auth)/login/page.tsx
  onboarding/page.tsx
  page.tsx                 # Overview (Panorama: region photos + Global markets)
  portal/page.tsx          # listings + filter bar + AI panel
  property/[id]/page.tsx   # detail page
  compare/page.tsx
  favourites/page.tsx
  staff/page.tsx           # activity + enquiries
  staff/properties/new/page.tsx
  api/assistant/route.ts   # LLM → filters
  api/admin/extract/route.ts # PDF → listing fields
components/  (FilterBar, PropertyCard, LockedCard, AssistantPanel, Globe, CompareTable, ...)
lib/         (filters.ts, currency.ts, search.ts, auth.ts, fallbackParser.ts)
data/        (kf-properties.json, sample-properties.json, source/, users.json, fx.json)
middleware.ts
```

---

## 9. Data

Knight Frank provided a UK dataset (PDF tracker, October 2024; see NOTES.md for the import and cleaning). Its job: populate cards, filters and detail pages; be the only source the AI searches; make the demo realistic.

Target schema (adapt to their columns, keep the original values):
```
id, name, city, country, region, assetClass, subType,
size, sizeUnit, netIncome, yield, price, currency, priceUsd,
tenure, description, highlights[], images[], lat, lng,
confidential (bool), status (active|archived), isSample (bool)
```
- Map countries to the 8 regions (UK separate from Europe).
- Compute `yield = netIncome / price × 100` only where missing, and flag computed values.
- Clean messy data (currencies, missing values, inconsistent names) and record the decisions for the technical note.
- Fictional additions must be marked `isSample: true` (disclosed as illustrative in the footer, not labelled on each card).

---

## 10. Build phases

1. **Setup:** Next.js repo, Tailwind/shadcn, deploy a blank app to Vercel on day 1.
2. **Data:** import + clean the dataset; FX + region mapping.
3. **Core flow:** login → onboarding → landing (cards first, globe after) → portal with filters → detail page. Deploy.
4. **AI assistant** + fallback parser + compare.
5. **Extras:** shortlist, recently viewed, map, recommendations, NDA/IM/enquiry journeys, locked confidential cards.
6. **Staff view + admin add-property with AI PDF pre-fill** (if time allows).
7. **Polish:** globe, motion, responsive, empty/loading/error states, accessibility.
8. **Deliverables:** README, one-page technical note, demo rehearsal.

Always keep a deployed, working version. Never leave the app broken between phases.

---

## 11. Deliverables

1. Live Vercel link.
2. GitHub repo with a clear README (setup, demo logins, env vars).
3. **One-page technical note:** stack, AI tools used, architecture, key decisions, features completed, features not completed, what to build next.
4. 10–15 minute demo following Sarah's journey, then the staff view.
5. Approximate total hours spent.

---

## 12. Working rules for Claude Code

- Edwin must be able to **explain every part** in the Q&A. After each phase, give a short plain-English explanation of what was built and how it works.
- Ask before major changes to scope, stack or data model.
- Prefer simple, readable code over clever code.
- Never put API keys in client code or commit them; use `.env.local` and Vercel env vars, and provide `.env.example`.
- Never invent property facts; all figures come from the dataset.
- **Commits and PRs: no Claude/AI attribution lines** (no `Co-Authored-By: Claude`, no "Generated with Claude Code"). Edwin's rule.
- Keep a running `NOTES.md`: decisions made, AI tools used for what, and hours per session (for the technical note).

## 13. Open items
- [x] Knight Frank sample dataset: received 2026-12-16 as a 23-page PDF (UK only). Imported as real UK listings; other regions stay fictional placeholders, as Knight Frank suggested. See NOTES.md.
- [x] Knight Frank brand: logo SVG received; "Capital Access" redesign built 2026-12-16/17 (see NOTES.md)
- [x] Property images: UK photos from the KF PDF; other regions CC0 stock labelled as samples
- [ ] Display currency preference
- [ ] Hosted database for the staff features: built on signed cookies for now (works in one browser; see NOTES.md "Staff area"). Neon Postgres via Vercel considered; needs Edwin's go-ahead
- [ ] AI provider and API key: moved from Groq to Claude on 2026-12-18 with a temporary key. Edwin to replace the key (`.env.local` and Vercel)
