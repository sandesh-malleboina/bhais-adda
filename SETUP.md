## Live URL

**https://wheretoapp.vercel.app** — production, auto-deployed from `main`.

---

# Running your own where to ?

Everything below is free-tier — no credit card anywhere. ~30 minutes.

## 1 · Supabase (~10 min)

1. [supabase.com](https://supabase.com) → new project (pick a region near your
   users). Save the DB password.
2. **SQL Editor** → paste all of [`supabase/schema.sql`](supabase/schema.sql) →
   Run. Idempotent — safe to re-run after any schema change.
3. **Settings → API** → copy three values for `.env.local`:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` / `sb_publishable_…` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` / `sb_secret_…` key → `SUPABASE_SERVICE_ROLE_KEY`
     (bypasses all security policies — server only, never in git)

## 2 · Google sign-in (~15 min, no billing account)

1. [console.cloud.google.com](https://console.cloud.google.com) → new project.
2. **Google Auth Platform → Branding**: app name, support email, developer
   contact email. For production mode also: home page URL, privacy policy URL
   (this app serves one at `/privacy`), and your domain under **Authorized
   domains** — add `wheretoapp.vercel.app` (a `*.vercel.app` subdomain is accepted).
3. **Audience** → Publish app. With only the `openid`, `email`, `profile`
   scopes (all this app ever asks for) there is no Google review and no user cap.
4. **Clients → Create client** → Web application:
   - JavaScript origins: leave **empty** (Supabase talks to Google, not your site)
   - Redirect URI, exactly: `https://<your-project-ref>.supabase.co/auth/v1/callback`
5. Supabase → **Authentication → Providers → Google** → paste client ID + secret.
6. Supabase → **Authentication → URL Configuration** → Site URL
   `http://localhost:3000`; Redirect URLs: `http://localhost:3000/**`,
   `http://localhost:3001/**`, and `https://wheretoapp.vercel.app/**`.

## 3 · Run locally

```bash
npm install
cp .env.example .env.local    # fill in the values from steps 1–2
npm run seed:admin            # SUPER_ADMIN_EMAILS becomes the super admin
npm run check:rls             # must end: "RLS and the invite gate hold."
npm run dev
```

Sign in → **Admin** → create your city → drop your own pin on **You** → hit
**Invite** on the map and send the link.

Optional: `node scripts/seed-demo.mjs <community-slug>` fills the map with
twelve fake members while you develop. Remove them in Supabase → Authentication
→ Users (filter `@bhais-adda.test`).

## 4 · Deploy (Vercel Hobby, ~5 min)

1. Push to a **private** GitHub repo. The commit author's email must belong to
   the same GitHub account that owns the Vercel project, or Hobby refuses to
   build (it reads as an outside collaborator).
2. [vercel.com/new](https://vercel.com/new) → import the repo → add the same
   env vars (set `NEXT_PUBLIC_SITE_URL` to the production URL) → deploy.
3. Add the production URL to Supabase's Redirect URLs (step 2.6) and to the
   Google consent screen's authorized domains (step 2.2).

`vercel.json` registers a daily cron on `/api/ping` — a free Supabase project
pauses after 7 days without traffic; this keeps it awake.
