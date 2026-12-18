# Knight Frank | Capital Access

A working prototype of a private, login-only portal where institutional investors can find Knight Frank's commercial property opportunities worldwide. They choose a region and asset class, filter, ask an AI assistant, unlock off-market deals with an NDA, and contact their advisor. Knight Frank staff see client activity and manage listings.

Built by Edwin for the Knight Frank AI Intern Technical Challenge, December 2026.

- **Live prototype:** https://knight-frank-portal-psi.vercel.app
- **One-page technical note:** [docs/technical-note.pdf](docs/technical-note.pdf)
- **Decision log:** [NOTES.md](NOTES.md)

## Demo accounts

The password is `demo123` for every account. They are also listed under "Demo accounts" on the sign-in page.

| Email | Who | Role |
|---|---|---|
| `user1@demo.com` | Sarah Al Mansoori, family office: European logistics, €50–200m, 6%+ yield | Investor |
| `user2@demo.com` | James Whitfield, pension fund: UK offices, freehold | Investor |
| `user3@demo.com` | Wei Chen, private equity: hotels in Asia and Australia | Investor |
| `advisor@demo.com` | Olivia Bennett | Knight Frank advisor |
| `admin@demo.com` | Daniel Price | Knight Frank admin |

All people and client companies are fictional.

## Five-minute tour

Use **one browser** throughout. There is no database, so activity is stored in the browser that made it.

1. Sign in as `user1@demo.com`. On the Overview, point at a region to preview it, then click **Europe**.
2. Open **Filters** and choose Industrial & Logistics. Then use **Jump to** to go straight to Middle East hotels without returning to the Overview.
3. Open the assistant (red button, bottom right) and ask: *"Show me logistics in Europe above 6.5%"*, then *"Compare the top three"*.
4. Open a property with a padlock, sign the NDA, then download its information memorandum (IM).
5. Save a deal with the heart, and use **Speak to Knight Frank** to send an enquiry.
6. Sign out, then sign in as `advisor@demo.com` to see what Sarah did.
7. Sign in as `admin@demo.com`, go to **Properties → Add property**, and upload the sample brochure linked there. AI fills in the form for you to review before publishing.

## Features

**Investors**
- Overview with eight regions, live counts, mandate matches, favourites and recently viewed
- Opportunities as cards, a list or a map, with filters for region, country, asset class, price, yield, tenure, income, size and confidentiality. Cities are found through search. Every search is a shareable address
- Property page with photos, key figures, highlights, location map, IM download, NDA, enquiry and meeting request
- Comparison, favourites, documents, meetings, enquiries, research and a profile with an editable mandate

**AI assistant**
- Understands plain-English requests and follow-ups, updates the portal's own filters, compares deals and answers questions about the property on screen
- Saves favourites and sends meeting or call requests, only after the investor says yes

**Knight Frank staff**
- Advisors: activity of their own clients, enquiries, meetings, NDA register and client pages
- Admins: all clients, an overview, user directory, activity history, and adding, editing and archiving properties

## Run it locally

Requires Node.js 20.9 or later.

```bash
npm install
cp .env.example .env.local   # then fill in the values below
npm run dev                  # http://localhost:3000
```

| Variable | Needed? | Purpose |
|---|---|---|
| `AUTH_SECRET` | In production | Any long random string. Signs the session and the other cookies |
| `ANTHROPIC_API_KEY` | Optional | Turns on the AI. Without it, the assistant uses a built-in keyword reader and brochures are not pre-filled in full |
| `ANTHROPIC_MODEL` | Optional | Overrides the model. Default: `claude-sonnet-5-5` |

Secrets belong only in `.env.local`, which Git ignores, and in the Vercel project settings.

## Tests

```bash
npm test            # unit and conversation tests; the AI is simulated, so it costs nothing
npm run test:live   # a short check against the real AI; needs a key and uses credit
npx tsc --noEmit    # type check
npm run lint
```

## Tech stack

Next.js 16 (App Router), React 19 and TypeScript · Tailwind CSS 4 and shadcn/ui · Claude Sonnet 5.5 through Anthropic's official SDK · Leaflet with Esri maps · jose for signed cookies · pdf-lib and unpdf for PDFs · Vitest · hosted on Vercel.

## Folder structure

```
app/            Pages, plus the API routes in app/api
components/     Interface components, grouped by feature
lib/            Business logic: filters, currencies, NDAs, sign-in, PDFs
lib/assistant/  The AI assistant: interpret → execute → respond → fact-check
data/           Listings, demo users, exchange rates, and the source data with its cleaning log
scripts/        Data import and other one-off tools
tests/          Unit, conversation and live AI tests
docs/           Technical note
proxy.ts        Sends signed-out visitors to the sign-in page
```

## Data

There are 95 listings. 50 are real UK opportunities from Knight Frank's Private Office tracker (October 2024); two of them have sold and are archived. The other 45 are fictional and cover the remaining regions. Figures from the tracker are kept as published. The four yields calculated here are labelled as such. Every cleaning decision is in [data/source/cleaning-log.md](data/source/cleaning-log.md).

## Known limits of the prototype

- **No database.** NDAs, enquiries, meetings and listing changes live in signed cookies, and favourites in local storage. Nothing carries over to another browser or device.
- **Demo security.** Demo accounts only: no single sign-on, multi-factor sign-in or tamper-proof audit log. NDAs are a typed signature, approved automatically.
- **Add property** uses library photos rather than uploads, and reads the brochure without storing it. The IM is generated from the listing's data.
- **Fixed exchange rates** ([data/fx.json](data/fx.json)), used only to filter and sort across currencies.
- **No emails are sent.** Requests appear in the staff area only.
