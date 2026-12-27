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
| **Plans** (`/c/[slug]`) | The community board. Post a plan from a preset — 🎬 Movie · 🥾 Trek · ✈️ Trip · 🍜 Food · 🎪 Fest · 🏠 Home · 🚆 Train — vote it up or down. Past plans move to Older. Up to ten things can be attached to a plan: a place, tickets, a bill split, a video, music, photos, the group chat |
| **Your notes** (on the map) | One pad per account for the things a plan does not hold — bring the speaker, ask Rohit about the cab, that place in Coorg for December. Saves itself as you type. Nobody else can read it, super admin included |

## Stack

Next.js (App Router) + Tailwind v4 on Vercel · Supabase for Postgres, Google
sign-in, and avatar storage · Leaflet on CARTO's keyless basemaps (Positron in
light, Dark Matter in dark), over OpenStreetMap data. Runs entirely on free
tiers: no credit card, no paid APIs, no AI calls. First-load JS stays light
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

`notes` is the one table with no shared read at all. Everywhere else, sharing a
community is what grants a read — `profiles_read` in particular hands your whole
profile row to anyone in your communities, which is why the pad is its own table
and not a column on `profiles`. Its policy is self-only and deliberately has no
super-admin exception, and the suite proves exactly that: a community-mate sees
nothing, cannot overwrite or delete it, a second pad per account is refused by
the primary key, and a super admin — who can otherwise see every community and
every plan — still reads zero rows.

## What this can carry

Measured, not read off a pricing page. `npm run measure` runs the app's own
queries against your data and prints the byte counts; the page-weight figures
come from a cold load of the deployed site with an empty cache.

| | Measured |
| --- | --- |
| Cold page load, from Vercel | **221 kB over 11 requests** (`/signin`, gzipped, empty cache) |
| Every client chunk the app has, all routes | 355 kB gzipped — the worst case for someone who visits every page, and then cached immutably |
| Supabase API, one whole session | **6.8 kB gzipped** — 0.7 kB app shell + 1.7 kB roster (16 members) + 4.6 kB board (10 plans, 54 RSVPs) |
| An avatar | 10 kB, served `max-age=31536000` from the CDN — fetched once per photo, then never again |
| A notes pad | one row, 4 kB of text at the very most |
| A map view | ~210 kB of tiles on a phone, ~490 kB on a desktop — **CARTO's bandwidth, not ours** |

Put those through the free tiers, assuming a member opens the app about 1.5
times a day (45 sessions a month):

| Free-tier limit | Works out to |
| --- | --- |
| **Vercel — 1M edge requests / month** | ~200 requests per member per month → **~5,000 monthly-active members.** The ceiling. |
| Supabase — 5 GB egress / month | 307 kB per member per month → ~17,000 members |
| Vercel — 100 GB transfer / month | ~1.7 MB per member per month → ~58,000 members |
| Supabase — 500 MB database | ~6 kB per member with a full notes pad → ~80,000 members |
| Supabase — 1 GB file storage | 10 kB an avatar → ~100,000 photos |
| Supabase Auth — 50,000 MAU | 50,000 members |

**So: roughly 5,000 monthly-active members**, and what runs out first is Vercel's
*request count* — not bandwidth, not the database, not storage. Every other limit
has an order of magnitude of headroom. The map is the heaviest thing on screen by
far and costs nothing, because CARTO serves the tiles.

Two things bite long before any of that, though:

- **A free Supabase project pauses after 7 days with no requests.** For twenty
  friends this is the only limit that will ever actually be reached — somebody
  has to open the app, or the database goes to sleep and everyone gets the
  "this is taking forever" screen.
- **Vercel's Hobby plan is non-commercial only.** The day this stops being
  something you hand to friends for free, the plan has to change.

Re-run `npm run measure` after anything that changes what a page fetches —
these numbers are only true of the app as it is today.

## Running your own

See [SETUP.md](SETUP.md) — Supabase project, Google OAuth client, env vars,
Vercel. About 30 minutes, all free tiers.

```bash
npm install
cp .env.example .env.local   # fill in your values
npm run seed:admin
npm run dev
```

`supabase/schema.sql` is the whole database in one idempotent file. Everything in
`supabase/migrations/` is also folded into it, so a fresh project needs only
schema.sql — an existing one needs the migrations it has not run yet, pasted into
the SQL editor in order.

```bash
npm run check:rls   # proves the security boundary still holds
npm run measure     # what one session costs, against your own data
```

Design notes and the original product spec live in [docs/SPEC.md](docs/SPEC.md).

## Designs

`designs/` holds three design pages made for the app before and during the build: `landing/`, `gen-z-pass/` and `motion-lab/`. Each is one self-contained HTML file.
