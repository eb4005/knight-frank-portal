# Knight Frank: Global Investment Portal (Prototype)

A working prototype of a private, login-only portal where institutional investors can find Knight Frank commercial real estate opportunities worldwide. They can browse by region and asset class, filter, ask an AI assistant, and request NDAs, IMs and advisor contact.

> Built for the Knight Frank AI Intern Technical Challenge. All people, companies and any fictional properties are **sample data**.

## Demo logins

| Email | Password | Role |
|---|---|---|
| `user1@demo.com` | `demo123` | Investor |
| `user2@demo.com` | `demo123` | Investor |
| `user3@demo.com` | `demo123` | Investor |
| `advisor@demo.com` | `demo123` | Knight Frank advisor |
| `admin@demo.com` | `demo123` | Knight Frank admin |

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill in values
npm run dev                  # http://localhost:3000
```

## Tech stack

Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · shadcn/ui · Lucide icons · deployed on Vercel.

## Environment variables

See [`.env.example`](.env.example). Secrets live only in `.env.local` (git-ignored) and in Vercel project settings.
