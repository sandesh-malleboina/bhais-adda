# where to ? 🏍️

A private, invite-only map of where your friends stay — plus a board for
planning what to do next.

**There is no sign-up.** A community leader sends you a personal invite link,
and opening that link is the only way in. No directory, no search, no public
profiles.

| Page | What it does |
| --- | --- |
| **Map** (`/`) | Everyone's home pin — their photo with an emoji badge. Tap a pin for their card, status, and one-tap Google Maps directions |
| **You** (`/me`) | Your name, photo, emoji, one-line status, and the pin where you stay |
| **Plans** (`/c/[slug]`) | The community board. Post a plan from a preset — 🎬 Movie · 🥾 Trek · ✈️ Trip · 🍜 Food · 🎪 Fest · 🏠 Home · 🚆 Train — vote it up or down. Past plans move to Older |

## Stack

Next.js (App Router) + Tailwind v4 on Vercel · Supabase for Postgres, Google
sign-in, and avatar storage · Leaflet with OpenStreetMap tiles. Runs entirely on
free tiers: no credit card, no paid APIs, no AI calls. First-load JS stays light
because Leaflet is lazy-loaded and there is no map SDK, no component library,
and no analytics.

## How the door works

1. A **super admin** (email in `SUPER_ADMIN_EMAILS`) creates a community from
   `/admin` and becomes its leader.
2. A **leader** generates single-use invite links from the map. Each link is a
   22-char random token, valid 7 days, revocable.
3. Opening `/join/<token>` → Google sign-in → membership. That `POST /api/join`
   route is the **only** privileged code path; everything else the browser does
   goes straight to Postgres and is checked by Row Level Security.
4. Signing in without an invite gets you a dead end, on purpose.

## Security model

Exact home coordinates for a whole community means RLS **is** the product's
security boundary, so it is tested, not assumed:

```bash
npm run check:rls
```

Creates throwaway users and proves: cross-community reads return zero rows,
membership cannot be forged or self-upgraded, plain members cannot kick or
delete for others, and reused / expired / revoked invites are all refused.
Run it after any change to `supabase/schema.sql`.

## Running your own

See [SETUP.md](SETUP.md) — Supabase project, Google OAuth client, env vars,
Vercel. About 30 minutes, all free tiers.

```bash
npm install
cp .env.example .env.local   # fill in your values
npm run seed:admin
npm run dev
```

Design notes and the original product spec live in [docs/SPEC.md](docs/SPEC.md).
