# Spec + Plan — invite-only community map with an events board

Name: **Bhai's Adda** (finalised). Slug `bhais-adda`.

---

## Context

A lightweight website — not an app — where a group of friends in one city can see **where each other lives**
(a permanent home pin, not live location) and **plan things together** (movies, treks, trips, food, fests).

The defining constraint is the door: you cannot find this site and sign up. A community has a **leader**, the
leader sends you a link, and that link is the only way in. No public directory, no discovery, no search.

Three pages, deliberately: a map, your profile, a community board. Nothing more captured than name, home
pin, display picture, an emoji, and an optional status line. No verification of anything.

Scope decisions already made:
- **Exact pins** — the marker sits where the member dropped it, no fuzzing.
- **Super admin creates communities** — one email in an env var (yours). You create "Bengaluru", you become
  its leader, leaders invite members and can promote a member to co-leader. Leaders cannot create communities.
- **Standalone project** — its own Supabase project, its own Google OAuth client, its own Vercel deploy.
  Not wired to any hackathon infrastructure.

One thing worth saying once: exact home coordinates for a city-sized community means the whole security
boundary is Supabase RLS plus the invite gate. That is a real boundary and it is testable — hence the
scripted RLS check in Verification below, which is not optional polish. The pin-drop screen should also say
plainly "everyone in this community will see this pin" so it is an informed choice.

### Has someone built this?

Both halves exist separately. Nobody I can find ships them as one product.

- *Where friends live, statically*: [Pinfrnz](https://apps.apple.com/us/app/-/id6757764921) (pin friends to
  cities, no accounts), [YourPond](https://www.yourpond.io/blog/best-apps-tracking-where-friends-live) (where
  friends live plus who-knows-whom), [OpenGroupMap](https://www.opengroupmap.com/) (share a link, everyone
  adds their location — closest to the map half), and community-directory map builders like
  [Mapme](https://mapme.com/features/create-a-map-with-pins/), [Atlist](https://www.atlist.com/free-tools/pin-map),
  [PamPam](https://www.pampam.city/templates/people-directory).
- *Live location*: Find My, Life360, [Glympse](https://apps.apple.com/us/app/glympse-share-your-location/id330316698),
  [Bump](https://play.google.com/store/apps/details?id=co.amo.android.location) (ex-Zenly team),
  [CircleMap](https://circlemap.io/) — all solving a different problem.
- *Friend-group event boards*: [Partiful and its alternatives](https://www.producthunt.com/products/partiful/alternatives)
  (Mixily, evo, Luma), Geneva; [Nextdoor](https://www.producthunt.com/products/partiful/alternatives) for
  locality-plus-events but with open, address-verified joining; [Places](https://www.places.is/) and
  [Mapa](https://apps.apple.com/us/app/mapa-group-travel-planner/id6777733374) for collaborative trip maps
  with voting on places.

So the map-of-homes exists, the events board exists, and the map builders exist — but not
*leader-gated city community + permanent avatar pins with an emoji badge + a text-only up/down-voted event
board*. The three things that make it not a clone: **the invite gate** (no signup path at all),
**permanence** (home, not a moving dot), and **one surface** for both "where are you" and "what are we doing".

---

## Stack

| Concern | Choice | Why |
| --- | --- | --- |
| Framework | Next.js (App Router) + TypeScript + Tailwind v4 | Static-ish pages, one API route, free Vercel deploy |
| DB / auth / files | Supabase — Postgres + Auth (Google) + Storage + RLS | One dependency covers all four; RLS lets the browser talk to the DB directly |
| Map | **Leaflet 1.9 directly**, no `react-leaflet` | ~44KB gz, and we only need pins + popups. Skipping the wrapper avoids React-version churn and gives full control of the marker HTML |
| Tiles | OpenStreetMap raster (CARTO Positron as the prettier swap) | No API key, no billing, correct attribution and we're low-volume |
| Geocoding | Drag the pin (primary) + debounced Nominatim search (optional) | Pin-drop needs no API at all; Nominatim is free at 1 req/s with a real User-Agent |
| Directions | Deep link to Google Maps | `https://www.google.com/maps/dir/?api=1&destination={lat},{lng}` opens the native app on mobile. Google where it counts, without the Maps JS SDK |

Deliberately **not** Google Maps JS API (needs a billing-enabled key, much heavier for pins-and-a-popup) and
**not** Mapbox/MapLibre (vector tiles need a provider key).

Map must be a client component loaded via `next/dynamic` with `ssr: false` — Leaflet touches `window` at
import time. Budget: first-load JS on the map page under ~150KB gz.

---

## Data model

```sql
-- one profile per user; one home pin, shared across every community they're in
profiles (
  id            uuid primary key references auth.users on delete cascade,
  display_name  text not null,
  avatar_url    text,
  emoji         text,          -- the badge drawn on top of the DP
  status        text,          -- optional, 140 chars
  lat, lng      double precision,
  area_label    text,          -- free text, "Indiranagar, Bengaluru"
  created_at, updated_at timestamptz default now()
)

communities (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  slug         text unique not null,
  center_lat, center_lng double precision,  -- default map view
  default_zoom int default 11,
  created_by   uuid references auth.users,
  created_at   timestamptz default now()
)

memberships (
  community_id uuid references communities on delete cascade,
  user_id      uuid references auth.users on delete cascade,
  role         text not null default 'member' check (role in ('leader','member')),
  joined_at    timestamptz default now(),
  primary key (community_id, user_id)
)

invites (
  token        text primary key,            -- 22-char url-safe nanoid
  community_id uuid references communities on delete cascade,
  created_by   uuid references auth.users,
  note         text,                        -- leader's own reminder, "for Rahul"
  max_uses     int default 1,
  uses         int default 0,
  expires_at   timestamptz default now() + interval '7 days',
  revoked      boolean default false,
  created_at   timestamptz default now()
)
invite_redemptions (token, user_id, redeemed_at, primary key (token, user_id))

events (
  id           uuid primary key default gen_random_uuid(),
  community_id uuid references communities on delete cascade,
  author_id    uuid references auth.users on delete cascade,
  kind         text not null,   -- movie|trek|trip|food|fest|home|train|other
  title        text not null,
  description  text not null default '',
  starts_on    date not null,
  starts_at    time,            -- nullable: "sometime that day"
  created_at   timestamptz default now()
)

event_votes (
  event_id uuid references events on delete cascade,
  user_id  uuid references auth.users on delete cascade,
  value    smallint not null check (value in (-1, 1)),
  primary key (event_id, user_id)
)

create view event_scores as
  select event_id,
         sum(value)                            as score,
         count(*) filter (where value = 1)     as ups,
         count(*) filter (where value = -1)    as downs
  from event_votes group by event_id;

app_admins (email text primary key)   -- seeded with your email
```

### RLS

Three `security definer` helpers, so policies never recurse through `memberships`:

```sql
is_member(c uuid)        -- exists membership (c, auth.uid())
is_leader(c uuid)        -- ... and role = 'leader'
shares_community(u uuid) -- auth.uid() and u share at least one community
is_app_admin()           -- auth.jwt()->>'email' in app_admins
```

| Table | Policy |
| --- | --- |
| `profiles` | SELECT `id = auth.uid() or shares_community(id)`; INSERT/UPDATE `id = auth.uid()` |
| `communities` | SELECT `is_member(id) or is_app_admin()`; INSERT `is_app_admin()` |
| `memberships` | SELECT `is_member(community_id)`; UPDATE role `is_leader(community_id)`; DELETE self-leave or `is_leader`; **no client INSERT** — server route only |
| `invites` | SELECT / INSERT / UPDATE(revoke) `is_leader(community_id)`; no anon read at all |
| `events` | SELECT + INSERT `is_member(community_id)` (INSERT also `author_id = auth.uid()`); DELETE `author_id = auth.uid() or is_leader(community_id)` |
| `event_votes` | SELECT `is_member` via the event; INSERT/UPDATE/DELETE `user_id = auth.uid()` |
| Storage `avatars` | public read; write only to `{auth.uid()}.jpg` |

Everything else the browser does goes straight to Supabase with the anon key. Only one operation needs
privilege, below.

---

## The gate

This is the part that has to be airtight, so it's stated as invariants first:

1. **Signing in is not joining.** Authentication and membership are separate everywhere in the code.
2. A signed-in user with zero memberships sees a dead end: *"You're signed in, but nobody has invited you
   yet."* No community list, no request-to-join, no search box.
3. Every read is scoped by `is_member()` in RLS — so even a leaked anon key enumerates nothing.

Flow:

1. Leader opens the community board → **Invite** → inserts an `invites` row (plain client insert, RLS checks
   leadership) → copies `https://app/join/<token>` into WhatsApp.
2. Invitee opens `/join/<token>`. A server component looks the token up with the **service role** and returns
   *only* `{ communityName, inviterName, valid, reason }` — never any member data. Renders "Rahul is inviting
   you to Bengaluru".
3. Not signed in → **Continue with Google**, with `redirectTo` carrying `/join/<token>` so the token survives
   the OAuth round trip.
4. Signed in → `POST /api/join { token }`. **The only privileged route.** Verifies the JWT, re-validates the
   invite inside a transaction (`not revoked`, `expires_at > now()`, `uses < max_uses`), inserts the
   membership and the redemption row, increments `uses`. Idempotent: redeeming when already a member is a
   silent success.
5. No profile yet → `/me?onboarding=1`. Name prefilled from Google, **Google profile photo prefilled as the
   DP** (so onboarding can be one tap), drop the pin, pick an emoji, optional status → land on the map.

---

## The three pages

### 1. `/` — Map
- Header: community `<select>` (only communities I'm in) + link to `/me`. Selection persists in `localStorage`
  and mirrors to `?c=slug`, shared with page 3.
- Full-height Leaflet map. Initial view = community center/zoom, then fit-bounds to the members present.
- Marker = `L.divIcon`: 44px circular avatar, white ring, **emoji badge bottom-right**. Own pin gets an accent ring.
- Click a pin → popup card: avatar, name, emoji, status, area label, member-since, and two buttons —
  **Directions** (Google Maps deep link) and **Copy pin**.
- Side sheet (bottom sheet on mobile): member list, filter by name; clicking a row flies to the pin and opens
  the popup.
- Leader only: **Invite someone** → modal with the generated link, copy button, and the list of live invites
  with revoke.

### 2. `/me` — Profile
- Edit display name; DP (upload/replace, or "use my Google photo"); emoji from a fixed grid of ~40 (no picker
  library); status (140 chars); home pin on a mini map — draggable marker, Nominatim search box, and
  "use my current location" via `navigator.geolocation`; area label.
- DP pipeline: client-side canvas resize to 256×256 JPEG (~25KB) → Storage `avatars/{uid}.jpg`. No server-side
  image work at all.
- Below: **Communities you're in** — name, member count, your role, links to that map and board, and Leave.
- Danger zone: delete profile and all memberships.

### 3. `/c/[slug]` — Community board
- Tabs: **Upcoming** (`starts_on >= today`, ascending) / **Older** (`starts_on < today`, descending).
- Composer starts with preset chips — one tap prefills kind, emoji, and a title placeholder:

  🎬 Movie · 🥾 Trek · ✈️ Trip · 🍜 Food · 🎪 Fest · 🏠 Home · 🚆 Train

  then title, description, date, optional time → Post.
- Event card: kind emoji + title, date/time chip, description, author avatar + name, score with ▲/▼, delete
  for the author (and the leader). One vote per person; clicking the same arrow undoes it, the other flips it.
- A **Top** toggle re-sorts Upcoming by score instead of date.
- Text-only is enforced at render: `whitespace-pre-wrap` plain text, never HTML or markdown. No uploads, no
  link previews.

Supporting routes, not "pages": `/signin`, `/join/[token]`, `/admin` (super admin: create a community, set its
center by dropping a pin, appoint leaders), and `POST /api/join`.

---

## Files

```
MAP_PROJ/
  app/
    layout.tsx  globals.css
    page.tsx                    # 1. map
    me/page.tsx                 # 2. profile
    c/[slug]/page.tsx           # 3. board
    signin/page.tsx
    join/[token]/page.tsx
    admin/page.tsx
    api/join/route.ts           # the one privileged route
  components/
    MapCanvas.tsx               # 'use client', dynamic({ssr:false}), owns all Leaflet
    MemberPin.ts                # divIcon HTML builder
    MemberCard.tsx  MemberList.tsx  CommunitySwitcher.tsx
    PinPicker.tsx               # draggable marker + Nominatim search + geolocate
    AvatarUpload.tsx  EmojiGrid.tsx
    EventComposer.tsx  EventCard.tsx  VoteButtons.tsx
    InviteModal.tsx
  lib/
    supabase/client.ts server.ts admin.ts   # anon / RLS-as-user / service role
    events.ts                   # EVENT_KINDS presets: key, emoji, label
    geo.ts                      # directions URL, distance, bounds
  supabase/
    schema.sql  policies.sql  seed.sql
  scripts/
    rls-check.mjs               # the security test
    seed-demo.mjs               # ~12 fake Bengaluru members
```

---

## Build order

Each phase ends somewhere demoable.

1. **Scaffold + auth.** Next.js, Tailwind, Supabase clients, Google sign-in, `/signin`, session middleware.
2. **Schema + RLS + admin.** `schema.sql`, `policies.sql`, seed `app_admins` with your email, `/admin`
   create-community with pin-drop center.
3. **The gate.** Invite creation, `/join/[token]`, `POST /api/join`, the zero-membership dead end.
4. **Onboarding / `/me`.** Name, DP upload + resize, emoji grid, status, pin picker.
5. **Map.** Leaflet canvas, avatar pins with emoji badges, popup card, directions, member list, switcher.
6. **Board.** Presets, composer, Upcoming/Older tabs, votes, delete.
7. **Polish.** Empty and loading states, mobile layout, `seed-demo.mjs`, bundle check.

---

## Verification

- **End-to-end in the browser preview**: sign in as admin → create "Bengaluru" → generate an invite → open it
  in an incognito window as a second Google account → onboard → both pins visible on both accounts → post an
  event → vote from both → author deletes it.
- **`scripts/rls-check.mjs`** — the security test, run it every phase after 2. With the anon key and a user
  who belongs to community A only: `select * from profiles`, `select * from events`, `select * from invites`
  for community B must all return **0 rows**. Then invite abuse: reusing a single-use token, an expired
  token, and a revoked token must each fail. This is a script, not a manual once-over.
- **Directions**: on a phone, the popup's Directions button must open the Google Maps app with the pin as
  destination.
- **Bundle**: `next build` output for `/` under the ~150KB gz first-load target.

---

## Not in v1

Live location. Chat. Notifications or push. Photos or links in events. RSVP lists. Comments. Public profiles.
Any way to discover or search for a community. A mobile app.

## Hosting and cost

**Everything is one Vercel deployment.** Next.js serves the UI *and* the single `/api/join` route from
the same project — there is no separate frontend host, no separate backend, no container to run.
One `git push`, one URL.

| Thing | Where | Plan | Cost | The limit that actually matters |
| --- | --- | --- | --- | --- |
| UI + the one API route | Vercel | Hobby | ₹0, no card | 100 GB data transfer/mo, 1M edge requests, 100 deploys/day. **No overage billing** — it pauses instead of charging. Non-commercial personal use only, which a friends' map is |
| Database, auth, avatar files | Supabase | Free | ₹0, no card | 500 MB DB, 500 MB file storage, 50k monthly active users, 2 active projects. **Pauses after 7 days with zero API requests** |
| Map tiles | OpenStreetMap | — | ₹0 | Fair-use policy; we're far below it. No API key, no account |
| Address search | Nominatim | — | ₹0 | 1 request/sec, needs a real User-Agent. Debounce the search box |
| Directions | Google Maps deep link | — | ₹0 | None — it's just a URL, not the Maps API. No billing account needed |
| Domain | `bhais-adda.vercel.app` | — | ₹0 | A custom domain is the only thing that would ever cost money, and it's optional |

**Total: ₹0/month, no credit card anywhere.** No AI credits either — this app makes zero model calls.

Two gotchas worth designing around now:

1. **The 7-day Supabase pause.** A friends' app goes quiet for a week easily, and then the site is
   dead until someone manually resumes the project. Fix: one Vercel Cron job hitting a trivial
   `/api/ping` that does `select 1`. Hobby allows a daily cron, which is enough.
2. **500 MB file storage** is ~20,000 avatars at 25 KB each. Not a real ceiling, but it *is* why the
   DP gets canvas-resized to 256×256 on the client rather than uploaded raw.

---

## Setup checklist (Sandesh does these)

Order matters — Google needs the Supabase project reference.

### 1. Supabase (~10 min)
1. [supabase.com](https://supabase.com) → sign in with GitHub. Free plan, no card asked.
2. **New project** → name `bhais-adda`, region **Mumbai / ap-south-1** (lowest latency from Bangalore).
   Generate the DB password and save it in a password manager — it isn't shown again.
3. Wait ~2 min for provisioning.
4. **Settings → API**, copy three things: the Project URL, the `anon` public key, and the
   `service_role` key. The `service_role` key bypasses every RLS policy — it goes in server env vars
   only, never in browser code, never in git.
5. If two projects already exist on the account, pause an old one — the free tier allows 2 active.

### 2. Google sign-in (~15 min, no billing account needed)
1. [console.cloud.google.com](https://console.cloud.google.com) → new project `bhais-adda`.
2. **APIs & Services → OAuth consent screen** → User type **External**. App name "Bhai's Adda",
   your email as both support and developer contact.
3. Scopes: add **only** `openid`, `userinfo.email`, `userinfo.profile`. These are *non-sensitive*,
   which is what keeps Google's verification review out of the picture entirely.
4. **Publish the app** (move it out of Testing to Production). In Testing mode every friend must be
   added by hand as a test user, capped at 100. Publishing removes the cap and — because the scopes
   are non-sensitive — needs no Google review.
5. **Credentials → Create credentials → OAuth client ID → Web application**:
   - Authorised JavaScript origins: `http://localhost:3000`, later `https://bhais-adda.vercel.app`
   - Authorised redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback` — exactly, using
     the ref from step 1. A single character off is the classic `redirect_uri_mismatch`.
6. Copy the Client ID and Client secret.
7. Back in Supabase → **Authentication → Providers → Google** → enable, paste both, save.
8. Supabase → **Authentication → URL Configuration**: Site URL `http://localhost:3000`; redirect
   allow list `http://localhost:3000/**` and `https://bhais-adda.vercel.app/**`.

### 3. GitHub + Vercel (~5 min, once phase 1 runs locally)
1. Create a **private** GitHub repo `bhais-adda` and push.
2. [vercel.com](https://vercel.com) → sign in with GitHub → Import the repo → Hobby plan, no card.
3. Paste the env vars below into Vercel → Settings → Environment Variables → deploy.

### 4. Environment variables
`.env.local` for development, the same set in Vercel for production:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=      # safe in the browser — RLS is the guard
SUPABASE_SERVICE_ROLE_KEY=          # server only. Never prefix this NEXT_PUBLIC_
SUPER_ADMIN_EMAILS=you@gmail.com    # seeds app_admins; you become the first leader
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

### 5. Hand to Claude
Write the values straight into `MAP_PROJ/.env.local` yourself rather than pasting secrets into chat,
and say which Google address should be the super admin.
