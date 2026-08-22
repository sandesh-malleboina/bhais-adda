'use client'

/**
 * The public face of the app. Every signed-out visitor lands here, and that is
 * two audiences at once: a friend holding an invite, and someone who found the
 * repo. So the primary action is signing in, and running your own is the
 * secondary one — the page reads as an invitation either way.
 *
 * Everything is drawn with the app's own tokens rather than fixed hexes, so the
 * whole page — illustration included — follows the theme button.
 */

import InstallApp from './InstallApp'
import MapCredit from './MapCredit'

const REPO = 'https://github.com/sandesh-malleboina/bhais-adda'

const PRESETS = [
  '🎬 movie', '🥾 trek', '✈️ trip', '🍜 food', '🎪 fest',
  '🏠 home', '🚆 train', '⚽ sport', '📌 other',
]

const DOOR = [
  {
    emoji: '🔗',
    title: 'a friend sends you a link',
    body: 'Your circle’s leader sends it from the map. Each link works once, expires in 7 days, and can be cancelled.',
  },
  {
    emoji: '🚪',
    title: 'the link is the door',
    body: 'Open it, sign in with Google, you’re in. Signing in without an invite gets you nowhere.',
  },
  {
    emoji: '📍',
    title: 'drop your pin',
    body: 'A name, a photo, an emoji, a one-line status, and the pin where you stay. That’s the whole profile.',
  },
]

const BOARD = [
  { title: 'the board decides', body: 'Every plan gets voted up or down. The score settles the argument.' },
  { title: '🙋 “I’m pulling up” means it', body: 'Saying yes is one-time — the database won’t let you back out.' },
  { title: '👻 no-shows are remembered', body: 'Commit to a plan and skip it, and the board marks you a ghost.' },
  { title: '📍 one tap to the route', body: 'Tap the venue for the journey from your pin, straight into Google Maps.' },
]

export default function Landing({
  isConfigured,
  busy,
  error,
  onSignIn,
}: {
  isConfigured: boolean
  busy: boolean
  error: string | null
  onSignIn: () => void
}) {
  return (
    <div className="min-h-dvh bg-paper text-ink">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-5 py-4">
          <span aria-hidden className="block -translate-y-[0.09em] text-[28px] leading-none">🚲</span>
          <span className="text-base font-extrabold uppercase leading-none tracking-[0.18em]">
            Where to ?
          </span>
          <nav className="hidden flex-1 items-center gap-7 pl-4 text-sm text-muted sm:flex">
            <a href="#the-door" className="hover:text-ink">the door</a>
            <a href="#the-board" className="hover:text-ink">the board</a>
            <a href="/privacy" className="hover:text-ink">privacy</a>
          </nav>
          <span className="flex-1 sm:hidden" />
          <a
            href={REPO}
            target="_blank"
            rel="noreferrer noopener"
            className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium hover:bg-paper"
          >
            GitHub
          </a>
        </div>
      </header>

      {/* hero */}
      <section className="mx-auto grid max-w-5xl items-center gap-12 px-5 py-14 lg:grid-cols-2 lg:py-20">
        <div className="flex flex-col items-start gap-5">
          <span className="rounded-full bg-accent-soft px-3.5 py-1.5 text-[13px] font-medium text-accent">
            invite-only · no sign-up · closed by design
          </span>
          <h1 className="text-[40px] font-semibold leading-[1.06] tracking-tight text-pretty sm:text-[52px]">
            Your people on a map. Your plans on a board.
          </h1>
          <p className="max-w-md text-[17px] leading-relaxed text-muted text-pretty">
            A private map of everyone’s home pin — each one opens their card, their one-line status,
            and directions in a single tap. Next to it, a board where the next movie, trek or trip
            gets posted, voted on, and actually happens.
          </p>

          {isConfigured ? (
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
              <button
                onClick={onSignIn}
                disabled={busy}
                className="rounded-full bg-accent px-6 py-3.5 text-[15px] font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                {busy ? 'taking you to Google…' : 'continue with Google'}
              </button>
              <a
                href={REPO}
                target="_blank"
                rel="noreferrer noopener"
                className="rounded-full border border-line bg-surface px-6 py-3.5 text-center text-[15px] font-medium hover:bg-paper"
              >
                run your own — it’s free
              </a>
            </div>
          ) : (
            <p className="rounded-card border border-line bg-surface p-4 text-sm text-muted">
              Supabase isn’t configured yet. Fill in <code>.env.local</code> and restart the dev
              server — see “Setup checklist” in SPEC.md.
            </p>
          )}

          {error ? <p className="text-xs text-down">{error}</p> : null}

          <div className="flex flex-wrap items-center gap-3">
            <InstallApp />
            <p className="text-[13px] text-muted">
              Signing in is not joining — you still need an invite link. There’s no sign-up here.
            </p>
          </div>
        </div>

        <MapArt />
      </section>

      {/* the door */}
      <section id="the-door" className="scroll-mt-4 border-y border-line bg-surface">
        <div className="mx-auto max-w-5xl px-5 py-16">
          <div className="max-w-xl">
            <h2 className="text-[32px] font-semibold tracking-tight">There’s no sign-up.</h2>
            <p className="mt-3 leading-relaxed text-muted text-pretty">
              A personal invite link is the only way in. No directory, no search, no public
              profiles — a dead end on purpose for everyone else.
            </p>
            <p className="mt-3 leading-relaxed text-muted text-pretty">
              This isn’t a place to meet people. It’s for a circle that already exists — the
              group chat that can never decide where to go. Nobody arrives here by searching,
              stumbling in, or asking nicely. Someone you know hands you the door.
            </p>
          </div>
          <div className="mt-9 grid gap-4 sm:grid-cols-3">
            {DOOR.map((d) => (
              <div key={d.title} className="rounded-card border border-line bg-paper p-6">
                <div aria-hidden className="text-[26px] leading-none">{d.emoji}</div>
                <h3 className="mt-3 font-semibold">{d.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{d.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* the board */}
      <section id="the-board" className="mx-auto max-w-5xl scroll-mt-4 px-5 py-16">
        <div className="max-w-xl">
          <h2 className="text-[32px] font-semibold tracking-tight">Post a plan. Vote. Show up.</h2>
          <p className="mt-3 leading-relaxed text-muted">
            Pick a preset, add a date, done. The board sorts the rest.
          </p>
        </div>

        <div className="mt-7 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <span key={p} className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-[13px]">
              {p}
            </span>
          ))}
        </div>

        <div className="mt-9 grid items-start gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <PlanPreview />
          <div className="grid gap-6">
            {BOARD.map((b) => (
              <div key={b.title}>
                <h3 className="font-semibold">{b.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">{b.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* promises */}
      <section className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-5xl gap-4 px-5 py-14 sm:grid-cols-2">
          <div className="rounded-card border border-line bg-paper p-7">
            <div aria-hidden className="text-[26px] leading-none">🔒</div>
            <h3 className="mt-3 text-lg font-semibold">Don’t put anything here</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              No phone numbers, no email addresses, no ID or payment details — not in your status,
              not in a plan. Everyone here already knows you; they have your number. The whole
              profile is a name, a picture, an emoji, one line and a pin, and that is all it should
              ever be. Every circle’s map is fenced off by row-level security, tested rather than
              assumed — but the surest way to keep something private is to not type it.
            </p>
          </div>
          <div className="rounded-card border border-line bg-paper p-7">
            <div aria-hidden className="text-[26px] leading-none">🪶</div>
            <h3 className="mt-3 text-lg font-semibold">Nothing heavy</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Next.js, Supabase and Leaflet with CARTO basemaps — all free tiers. No credit card, no
              paid APIs, no AI calls, no analytics, no app to install.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-5 py-9 sm:flex-row sm:items-center">
          <div>
            <div className="font-extrabold uppercase tracking-[0.18em]">Where to ?</div>
            <div className="mt-1 text-[13px] text-muted">made by ~simham ❤️</div>
          </div>
          <span className="flex-1" />
          <div className="flex flex-col gap-2 sm:items-end">
            <nav className="flex flex-wrap items-center gap-5 text-sm text-muted">
              <a href={REPO} target="_blank" rel="noreferrer noopener" className="hover:text-ink">GitHub</a>
              <a href="/privacy" className="hover:text-ink">Privacy</a>
              <a href="/terms" className="hover:text-ink">Terms</a>
            </nav>
            <MapCredit className="text-xs text-muted" />
          </div>
        </div>
      </footer>
    </div>
  )
}

/**
 * A drawn stand-in for the real map — pins, one open card, CARTO Positron-ish
 * geography. Tokens rather than hexes, so it reads correctly in dark mode too.
 */
function MapArt() {
  return (
    <div className="relative aspect-4/3 w-full overflow-hidden rounded-card border border-line shadow-lg">
      <svg viewBox="0 0 560 420" className="absolute inset-0 size-full" aria-hidden>
        <rect width="560" height="420" fill="var(--color-line)" />
        <path
          d="M -20 70 C 120 96, 180 46, 320 76 C 440 100, 520 66, 580 90 L 580 -20 L -20 -20 Z"
          fill="var(--color-muted)"
          opacity="0.22"
        />
        <ellipse cx="470" cy="360" rx="120" ry="70" fill="var(--color-muted)" opacity="0.13" />
        <ellipse cx="50" cy="300" rx="80" ry="55" fill="var(--color-muted)" opacity="0.13" />
        <g stroke="var(--color-surface)" fill="none" strokeLinecap="round">
          <path d="M 180 -10 C 190 110, 150 240, 200 430" strokeWidth="11" />
          <path d="M 390 -10 C 370 130, 425 280, 400 430" strokeWidth="11" />
          <path d="M -10 190 C 140 172, 300 222, 570 182" strokeWidth="9" />
          <path d="M -10 310 C 120 292, 300 334, 570 300" strokeWidth="7" />
          <path d="M 60 110 C 140 140, 200 122, 260 150" strokeWidth="4" />
          <path d="M 300 380 C 360 362, 430 380, 480 352" strokeWidth="4" />
        </g>
        <g fill="var(--color-paper)" opacity="0.75">
          <rect x="210" y="86" width="26" height="16" rx="2" />
          <rect x="246" y="98" width="18" height="14" rx="2" />
          <rect x="118" y="236" width="22" height="14" rx="2" />
          <rect x="424" y="170" width="24" height="16" rx="2" />
          <rect x="300" y="276" width="20" height="14" rx="2" />
        </g>
      </svg>

      <Pin left="12%" top="60%" initial="T" badge="🎸" />
      <Pin left="70%" top="55%" initial="S" badge="🏍️" me />
      <Pin left="14%" top="22%" initial="K" badge="😶‍🌫️" away />
      <Pin left="47%" top="72%" initial="A" badge="🥾" />

      {/* the open member card */}
      <div className="absolute left-1/2 top-6 w-[min(258px,80%)] -translate-x-1/2 rounded-card border border-line bg-surface p-4 shadow-lg">
        <div className="flex items-start gap-3">
          <div className="relative shrink-0">
            <span className="grid size-13 place-items-center rounded-full bg-accent-soft text-xl font-semibold text-accent">
              A
            </span>
            <span aria-hidden className="absolute -bottom-1 -right-1 rounded-full bg-surface p-0.5 text-base leading-none shadow">
              🥾
            </span>
          </div>
          <div className="min-w-0">
            <div className="font-semibold">Ananya</div>
            <p className="text-sm">free this weekend, someone plan something</p>
            <p className="mt-1 text-xs text-muted">Indiranagar · 3.2 km away</p>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <span className="flex-1 rounded-full bg-accent px-3 py-2 text-center text-sm font-medium text-white">
            take me there
          </span>
          <span className="rounded-full border border-line px-3 py-2 text-sm text-muted">copy pin</span>
        </div>
      </div>

      {/* The real map's +/- control, drawn in. Sits well above the attribution
          strip so the two never touch, same as on the live map. */}
      <div className="absolute bottom-8 right-3 flex w-[30px] flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-sm">
        <span className="grid h-7 place-items-center border-b border-line text-base leading-none">+</span>
        <span className="grid h-7 place-items-center text-base leading-none">−</span>
      </div>

      <div className="absolute bottom-0 right-0 rounded-tl-md bg-surface/80 px-1.5 py-0.5 text-[10px] text-muted">
        © OpenStreetMap · © CARTO
      </div>
    </div>
  )
}

function Pin({
  left, top, initial, badge, me = false, away = false,
}: {
  left: string; top: string; initial: string; badge: string; me?: boolean; away?: boolean
}) {
  return (
    <div className="absolute size-11" style={{ left, top }}>
      <span
        className={`grid size-11 place-items-center rounded-full border-[3px] bg-accent-soft font-bold text-accent shadow-md ${
          me ? 'border-accent' : 'border-surface'
        } ${away ? 'opacity-55 grayscale-[0.4]' : ''}`}
      >
        {initial}
      </span>
      {/* Away pins wear the plane top-left, same as the real map. */}
      <span
        aria-hidden
        className={`absolute rounded-full bg-surface p-[3px] text-[15px] leading-none shadow ${
          away ? '-left-1 -top-1' : '-bottom-1 -right-1'
        }`}
      >
        {badge}
      </span>
    </div>
  )
}

/** A static echo of a real board card — enough to show the shape, no data needed. */
function PlanPreview() {
  return (
    <article className="rounded-card border border-line bg-surface p-4 shadow-lg">
      <div className="flex gap-3">
        <div className="flex w-10 shrink-0 flex-col items-center gap-1">
          <span className="leading-none text-up">▲</span>
          <span className="text-sm font-semibold text-up">7</span>
          <span className="leading-none text-muted">▼</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="font-semibold">🥾 Skandagiri sunrise trek</h3>
            <span className="rounded-full bg-paper px-2 py-0.5 text-xs text-muted">
              Sun 23 Aug · 4:30 AM
            </span>
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
              tmrw
            </span>
          </div>
          <p className="mt-2 text-sm">Leaving Silk Board at 2 AM. Two cars. Maggi at the top, obviously.</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <span className="rounded-full bg-paper px-2.5 py-1 text-xs">📍 Skandagiri</span>
            <span className="rounded-full bg-paper px-2.5 py-1 text-xs">💸 settle up</span>
            <span className="rounded-full bg-paper px-2.5 py-1 text-xs">🗓️</span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-accent px-3 py-1.5 text-xs font-medium text-accent">
              🙋 I’m pulling up
            </span>
            <span className="text-xs text-muted">5 locked in</span>
          </div>
        </div>
      </div>
    </article>
  )
}
