# Bhai's Adda

A private map of where the bhais stay, and a board for what we're planning next.

There is **no sign-up**. A community leader sends you a link; opening that link is
the only way in. Signing in with Google is not the same as joining — a signed-in
stranger with no invite sees a dead end and nothing else.

Three pages:

| Page | What it does |
| --- | --- |
| `/` | The map. Everyone's home pin, their photo with an emoji badge on it, tap for their card and directions |
| `/me` | Your name, photo, emoji, status, and the pin where you stay. Plus the addas you're in |
| `/c/[slug]` | The board. Post a plan from a preset — 🎬 Movie, 🥾 Trek, ✈️ Trip, 🍜 Food, 🎪 Fest, 🏠 Home, 🚆 Train — vote it up or down, past plans move to Older |

Runs entirely on free tiers: Vercel Hobby, Supabase Free, OpenStreetMap tiles,
Nominatim search. No credit card, no API keys beyond Supabase's own, no AI calls.

## Setup

**Follow [SETUP.md](SETUP.md)** — every click, with links already pointed at the
project, and a note on which steps only you can do.

The short version: run `supabase/schema.sql` in the Supabase SQL editor, create a
Google OAuth client and paste it into Supabase Auth, fill in `.env.local`, then:

```bash
npm install
npm run seed:admin    # makes SUPER_ADMIN_EMAILS a super admin
npm run check:rls     # the security test — must pass before real addresses go in
npm run dev
```

## Security

Exact home coordinates for a whole city means RLS plus the invite gate *is* the
security boundary, so it's tested rather than assumed:

```bash
npm run check:rls
```

That spins up throwaway users and proves a member of one community cannot read
another community's profiles, events, invites or member list; cannot insert their
own membership; cannot call `redeem_invite` from the browser; and that reused,
expired and revoked invites are all refused. It cleans up after itself. Run it
after any change to `supabase/schema.sql`.

## Shape of the code

```
app/
  page.tsx              map
  me/page.tsx           profile + onboarding
  c/[slug]/page.tsx     board
  join/[token]/page.tsx the invite door
  admin/page.tsx        create communities, manage leaders
  api/join/route.ts     the ONLY privileged route
components/             MapCanvas (raw Leaflet), PinPicker, cards, composer
lib/                    supabase clients, hooks, event presets, geo helpers
supabase/schema.sql     tables, RLS, triggers, storage, redeem_invite()
scripts/                seed-admin, seed-demo, rls-check
```

Notes on a few deliberate choices:

- **Raw Leaflet, no react-leaflet.** ~43 KB gz, and marker HTML is built by hand
  so the avatar-plus-emoji pin is exactly what we want. It is lazy-loaded, so it
  costs nothing until the map renders.
- **No Google Maps API.** It needs a billing-enabled account even inside the free
  quota. Directions are a plain deep link instead, which opens the Google Maps app
  on a phone.
- **Vote counts are denormalised** onto `events` by a trigger, so a board is one
  query rather than an aggregate the client has to assemble.
- **Flatmates don't hide each other.** Pins at the same address are fanned out by
  a few pixels; the stored coordinates and the directions link stay exact.
- **Text only, escaped.** Event descriptions render as plain text, and the marker
  HTML escapes every member-supplied string — a display name is otherwise a fine
  place to hide a `<script>` tag.
