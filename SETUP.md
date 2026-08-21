# Setting up Bhai's Adda — every click

Your Supabase project ref is **`csnobfftddxvuykwdmyn`**, so every link below is
already pointed at your project. Total time: about 20 minutes.

## What I can't do for you, and why

| Step | Can Claude do it? | Why not |
| --- | --- | --- |
| Run the database schema | **Only via MCP, after you authenticate it** | The MCP server is configured, but connecting it needs a browser sign-in |
| Copy your API keys | No | They're behind your dashboard login |
| Create the Google OAuth client | **No — and no tool can** | Google deliberately provides no API for creating OAuth clients. It is console-clicks only, for anyone |
| Paste the Google secret into Supabase | No | I'm not allowed to handle credentials, and it's behind your login |
| Deploy to Vercel | Only after you connect the repo once | Needs your GitHub/Vercel sign-in |

So: the Google half is unavoidably manual. The Supabase half I can take over
once you authenticate the MCP server — see the last section.

---

## 1 · Supabase: run the schema (3 min)

1. Open the SQL editor:
   **https://supabase.com/dashboard/project/csnobfftddxvuykwdmyn/sql/new**
2. Open `supabase/schema.sql` in this project, select all, copy.
3. Paste into the editor and press **Run** (or ⌘↵).

You should see "Success. No rows returned." That one file creates the tables, all
the security policies, the triggers, the avatar storage bucket, and the invite
redemption function.

## 2 · Supabase: copy your keys (2 min)

1. Open **https://supabase.com/dashboard/project/csnobfftddxvuykwdmyn/settings/api**
   (left sidebar: **Project Settings → API**)
2. You'll see one of two layouts:
   - **Newer:** a `Publishable key` starting `sb_publishable_…` and a
     `Secret key` starting `sb_secret_…`
   - **Older:** an `anon` key and a `service_role` key, both long `eyJ…` strings
     (possibly under a **Legacy API keys** tab)
3. Either pair works. Open `.env.local` — I've already filled in the URL — and paste:

   | Paste this key | Into this line |
   | --- | --- |
   | `anon` or `sb_publishable_…` | `NEXT_PUBLIC_SUPABASE_ANON_KEY=` |
   | `service_role` or `sb_secret_…` | `SUPABASE_SERVICE_ROLE_KEY=` |
   | your Google email address | `SUPER_ADMIN_EMAILS=` |

The service_role / secret key bypasses every security policy in the app. It
belongs only in `.env.local` and in Vercel's environment variables. `.env.local`
is already gitignored.

## 3 · Google: create the sign-in client (10 min)

This is the fiddly part. Take it slowly — one wrong character in step 6 is the
single most common failure.

1. Go to **https://console.cloud.google.com/projectcreate**
2. Name it `bhais-adda` → **Create**. Wait for it to switch to the new project
   (check the project name in the top bar). **No billing account needed.**
3. In the left sidebar find **Google Auth Platform** (on older consoles:
   **APIs & Services → OAuth consent screen**). Direct link:
   **https://console.cloud.google.com/auth/overview**
4. It'll ask you to configure the consent screen:
   - **App name:** `Bhai's Adda`
   - **User support email:** your email
   - **Audience / User type:** **External**
   - **Developer contact:** your email
   - Save through to the end.
5. Go to **Developer contact information** and put `owner@example.com` in
   **Email addresses**. **Save.** This is a required field, and leaving it blank
   is what produces *"Your app's OAuth configuration is incomplete."*
6. **Stay in Testing. Do not try to publish.** See "Why not publish" below.
   Instead, go to **Audience → Test users → Add users** and add the Gmail address
   of every person you invite. Up to 100. Nobody outside that list can sign in.
7. Go to **Clients** → **Create client**
   (**https://console.cloud.google.com/auth/clients**):
   - **Application type:** `Web application`
   - **Name:** `bhais-adda web`
   - **Authorised JavaScript origins: leave completely empty.** Your site never
     talks to Google — Supabase does — so there is no browser origin to authorise.
   - Under **Authorised redirect URIs**, add exactly this one line and nothing else:
     ```
     https://csnobfftddxvuykwdmyn.supabase.co/auth/v1/callback
     ```
   - **Create**
8. A box pops up with **Client ID** and **Client secret**. Keep it open, or copy
   both somewhere for the next step.

### Why not publish

Publishing an External app requires a home page, a privacy policy and a terms
URL, all on an **Authorized Domain**. Google validates those against the Public
Suffix List, and `vercel.app` is on it — you do not own `vercel.app`, so Google
will not accept it no matter what you put in the box. Publishing therefore needs
a domain you actually own, which costs money.

Testing mode has no such requirement, and it costs nothing. The only price is
adding each friend's Gmail as a test user before they can sign in — which is one
extra step next to the invite link you were already sending them by hand.

Your session won't expire weekly, either: Google's 7-day testing-mode refresh
token only governs Google's own tokens, and Supabase issues its own session after
the one-time exchange.

If you later want to open it up, buy a domain (about ₹900/year), point it at
Vercel, register it as an Authorized Domain, and use these two pages that already
exist and are live:

- https://bhais-adda.vercel.app/privacy
- https://bhais-adda.vercel.app/terms

If you ever see the error `redirect_uri_mismatch`, it is always step 6's redirect
URI. Compare it character by character with the line above.

## 4 · Wire Google into Supabase (2 min)

1. Open **https://supabase.com/dashboard/project/csnobfftddxvuykwdmyn/auth/providers**
2. Find **Google**, toggle it **on**.
3. Paste the **Client ID** and **Client Secret** from step 3.7. **Save**.

## 5 · Tell Supabase which URLs may receive a login (2 min)

1. Open **https://supabase.com/dashboard/project/csnobfftddxvuykwdmyn/auth/url-configuration**
2. **Site URL:** `http://localhost:3001`
3. Under **Redirect URLs**, add each of these three:
   ```
   http://localhost:3001/**
   http://localhost:3000/**
   https://bhais-adda.vercel.app/**
   ```
   The two local ports because `next dev` moves to 3001 when something already
   holds 3000. **The third one is required or sign-in on the live site will
   fail** — the site is already deployed.

## 6 · Run it

```bash
cd ~/Desktop/MAP_PROJ
npm run seed:admin
npm run check:rls
npm run dev
```

- `seed:admin` puts your email in the `app_admins` table, which is what lets you
  create communities.
- `check:rls` is the security test. It should end with **"RLS and the invite gate
  hold."** If it doesn't, stop and send me the output — something in step 1 didn't
  apply cleanly, and until it passes, home addresses aren't properly protected.

Then, in the browser:

1. Sign in with Google.
2. Go to **Admin** → create `Bengaluru`, drop the pin on the city, **Create**.
   You're now its leader.
3. Fill in your own profile — name, photo, emoji, your pin.
4. Back on the **Map**, hit **Invite**, and send that link to one friend to test
   the door from the outside.

Want the map to look alive while you're still building?
`node scripts/seed-demo.mjs bengaluru` adds twelve fake Bengaluru members.
They're real auth accounts with random passwords — delete them later from
Authentication → Users by filtering for `@bhais-adda.test`.

## 7 · Vercel — already done

Live at **https://bhais-adda.vercel.app**, deployed to your personal
`sandesh-malleboina's projects` scope (not the Plum work team), on the free Hobby plan.
All four environment variables are set for Production and Preview. `vercel.json`
registers a daily cron on `/api/ping` so the Supabase project never hits its
seven-day inactivity pause.

To ship a change later:

```bash
cd ~/Desktop/MAP_PROJ && vercel deploy --prod
```

The one thing still outstanding is adding `https://bhais-adda.vercel.app/**` to
the Supabase redirect list in step 5.

## 8 · Let Claude drive Supabase next time

I've already added both MCP servers to `.mcp.json`. To switch them on, in a
**regular terminal** (not this session — the sign-in needs a browser):

```bash
cd ~/Desktop/MAP_PROJ
claude
```

then inside that session:

```
/mcp
```

Pick **supabase** → **Authenticate**, then **vercel** → **Authenticate**.

Once that's done, a future session can run migrations, inspect tables, read logs
and check deployments directly — so step 1 and most debugging stop being your job.
It still cannot do step 3: Google has no API for creating OAuth clients.

Optional, and up to you — Supabase also publishes skills for AI tools:

```bash
npx skills add supabase/agent-skills
```

That installs third-party instructions into your Claude config, so read what it
adds if that matters to you. Nothing in this project needs it.
