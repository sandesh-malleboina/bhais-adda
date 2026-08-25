/**
 * The eleven cards, in order. Each one visually mocks the real piece of the
 * app it's teaching — static markup built to match the shipped components
 * (MemberCard's badges, EventCard's vote arrows, the real preset chips, the
 * real notes placeholder) rather than fresh illustrations, so the deck stays
 * honest about what the app actually looks like. Copy matches the app's
 * established voice: lowercase, terse, "locked in" / "pull someone in" /
 * "scenes" rather than generic explainer language.
 *
 * Purely presentational — no props, no data. `OnboardingDeck` owns the index,
 * the gesture, and the dots; this file is just the eleven things it flips
 * through.
 */

const frame = 'rounded-xl border border-line bg-paper p-3'

export type Card = { title: string; body: React.ReactNode; visual: React.ReactNode }

export const CARDS: Card[] = [
  // 1 — the map
  {
    title: 'this is the map',
    body: (
      <>
        everyone&rsquo;s home pin, live. tap one for their card, their status, and
        one-tap directions. drop your own from <b>You</b>.
      </>
    ),
    visual: (
      <div className={frame}>
        <div className="relative h-24 overflow-hidden rounded-lg bg-ink/90">
          <svg viewBox="0 0 320 96" className="absolute inset-0 h-full w-full">
            <path d="M -10 25 C 60 12, 140 38, 320 20" stroke="#3a3f36" strokeWidth="4" fill="none" strokeLinecap="round" />
            <path d="M 40 -10 C 55 35, 30 70, 70 106" stroke="#3a3f36" strokeWidth="4" fill="none" strokeLinecap="round" />
          </svg>
          <span className="absolute left-6 top-5 size-5 rounded-full border-2 border-ink/90 bg-[#4a3a2a]" />
          <span className="absolute left-28 top-11 size-5 rounded-full border-2 border-ink/90 bg-accent shadow-[0_0_0_3px_rgba(217,96,12,0.35)]" />
          <span className="absolute left-[190px] top-4 size-5 rounded-full border-2 border-ink/90 bg-[#3a4a3a]" />
        </div>
        <div className="mt-2.5 flex items-center gap-2">
          <span className="grid size-6 place-items-center rounded-full bg-accent-soft text-[11px] font-bold text-accent">M</span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold">Meera</span>
            <span className="block text-[10px] text-muted">2.1 km away</span>
          </span>
          <span className="rounded-full bg-accent px-2.5 py-1 text-[10px] font-bold text-white">take me there</span>
        </div>
      </div>
    ),
  },

  // 2 — chat
  {
    title: 'one chat, whole crew',
    body: (
      <>
        &ldquo;anyone up for chai rn&rdquo; beats five separate DMs. one thread,
        everyone in the community sees it, live.
      </>
    ),
    visual: (
      <div className={frame}>
        <div className="mb-2.5 flex items-start gap-2">
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-[#3a4a3a] text-[10px] font-bold">R</span>
          <span className="min-w-0">
            <span className="block text-[10px] text-muted">Rohit · 9:41 pm</span>
            <span className="block text-xs">anyone up for chai rn</span>
          </span>
        </div>
        <div className="mb-2.5 flex items-start gap-2">
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-accent-soft text-[10px] font-bold text-accent">M</span>
          <span className="min-w-0">
            <span className="block text-[10px] text-muted">Meera · 9:42 pm</span>
            <span className="block text-xs">omw, 10 min</span>
          </span>
        </div>
        <div className="rounded-full border border-line bg-surface px-3 py-1.5 text-[11px] text-muted">say something&hellip;</div>
      </div>
    ),
  },

  // 3 — your notes
  {
    title: 'somewhere just for you',
    body: (
      <>
        the thing you&rsquo;ll forget by the time you get home &mdash; jot it here. it
        saves itself, and it&rsquo;s only ever yours.
      </>
    ),
    visual: (
      <div className={frame}>
        <p className="mb-2 text-xs font-semibold">your notes</p>
        <div className="rounded-lg border border-line bg-surface px-2.5 py-2 text-[11px] leading-[1.7] text-muted">
          bring the speaker
          <br />
          ask rohit about the cab
          <br />
          that place in coorg, for december
        </div>
        <p className="mt-2 text-[10px] text-muted">
          only you can see this &mdash; not your community, not a leader.
        </p>
      </div>
    ),
  },

  // 4 — invite-only
  {
    title: 'nobody gets in by accident',
    body: (
      <>
        no sign-up, no directory. someone already in has to personally pull you
        in &mdash; same as whoever pulled you in did.
      </>
    ),
    visual: (
      <div className={`${frame} flex items-center justify-center gap-3.5 py-4`}>
        <span className="text-[32px] leading-none">🚪</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-muted">
          <path d="M9 6l6 6-6 6" />
        </svg>
        <span className="rounded-full bg-accent-soft px-2.5 py-1.5 font-mono text-[10px] font-bold text-accent">
          wheretoapp.vercel.app/join/•••
        </span>
      </div>
    ),
  },

  // 5 — leader powers
  {
    title: 'every community has a leader',
    body: (
      <>
        they pull people in, edit the community, and can kick someone out. one
        👑 per community, always.
      </>
    ),
    visual: (
      <div className={`${frame} p-1.5`}>
        <div className="flex items-center gap-2.5 border-b border-line px-2 py-2.5">
          <span className="grid size-7 place-items-center rounded-full bg-accent-soft text-xs font-bold text-accent">S</span>
          <span className="flex flex-1 items-center gap-1 text-xs font-semibold">
            <span className="text-[11px]">👑</span>Sandesh
          </span>
          <span className="rounded-full bg-accent px-2 py-1 text-[9px] font-bold text-white">+ pull someone in</span>
        </div>
        <div className="flex items-center gap-2.5 px-2 py-2.5">
          <span className="grid size-7 place-items-center rounded-full bg-[#3a4a3a] text-xs font-bold">R</span>
          <span className="flex-1 text-xs">Rohit</span>
          <span className="rounded-full border border-down/40 px-2 py-1 text-[9px] font-bold text-down">kick out</span>
        </div>
      </div>
    ),
  },

  // 6 — one leader, always
  {
    title: 'a community can’t go leaderless',
    body: <>leaving as leader? pick who&rsquo;s next &mdash; you leave in that same step.</>,
    visual: (
      <div className={frame}>
        <p className="mb-0.5 text-xs font-semibold">you&rsquo;re the leader &mdash; hand it to someone first</p>
        <p className="mb-2.5 text-[11px] text-muted">pick the next leader; you leave in the same step.</p>
        <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-2">
          <span className="text-xs">👑</span>
          <span className="text-xs font-semibold">Meera</span>
        </div>
      </div>
    ),
  },

  // 7 — super lead
  {
    title: 'super leads see everything',
    body: (
      <>
        one or two people oversee every community on the app &mdash; badged
        wherever you see them, in every one you&rsquo;re in.
      </>
    ),
    visual: (
      <div className={`${frame} flex items-center gap-2.5 py-4`}>
        <span className="grid size-9 place-items-center rounded-full bg-accent-soft text-sm font-bold text-accent">S</span>
        <span className="text-xs font-semibold">Sandesh</span>
        <span className="rounded-full bg-accent px-2 py-1 text-[10px] font-semibold text-white">super lead</span>
      </div>
    ),
  },

  // 8 — privacy
  {
    title: 'don’t post your number here',
    body: (
      <>
        this is for &ldquo;free after 8&rdquo;, not contact details &mdash; and this
        whole community already knows who you are.
      </>
    ),
    visual: (
      <div className={frame}>
        <p className="mb-1.5 text-[11px] font-semibold text-muted">status</p>
        <div className="mb-2 rounded-lg border border-line bg-surface px-2.5 py-2 text-xs text-muted line-through decoration-down">
          call me, 98••• ••• •••
        </div>
        <p className="rounded-lg bg-accent-soft px-2.5 py-2 text-[11px] leading-relaxed text-accent">
          no phone numbers, emails, or anything private &mdash; everyone here
          already knows you and has your number.
        </p>
      </div>
    ),
  },

  // 9 — scenes
  {
    title: 'this is scenes',
    body: (
      <>
        post a plan, vote it up. saying you&rsquo;re pulling up is binding &mdash; no
        take-backs, no ghosting without the board knowing.
      </>
    ),
    visual: (
      <div className={frame}>
        <div className="flex gap-2.5">
          <div className="flex flex-col items-center gap-px pt-0.5 text-[11px]">
            <span className="text-up">▲</span>
            <span className="font-bold">6</span>
            <span className="text-muted">▽</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="mb-1 text-xs font-semibold">🎬 late show, Rex</p>
            <p className="mb-2 text-[11px] text-muted">Tue, 25 Aug · 10:45 pm</p>
            <div className="flex items-center gap-1.5">
              <span className="rounded-full border border-accent px-2 py-1 text-[10px] font-semibold text-accent">
                🙋 I&rsquo;m pulling up
              </span>
              <span className="-ml-0.5 flex">
                <span className="size-4 rounded-full border-2 border-paper bg-[#4a3a2a]" />
                <span className="-ml-1.5 size-4 rounded-full border-2 border-paper bg-[#3a4a3a]" />
                <span className="-ml-1.5 size-4 rounded-full border-2 border-paper bg-accent-soft" />
              </span>
              <span className="text-[10px] text-muted underline decoration-dotted underline-offset-2">3 locked in</span>
            </div>
          </div>
        </div>
      </div>
    ),
  },

  // 10 — creating a plan
  {
    title: 'trek this weekend? say so',
    body: (
      <>
        a plan that only lives in chat dies in chat. post it as a scene and
        it&rsquo;s real &mdash; people can vote it up and lock in.
      </>
    ),
    visual: (
      <div className={frame}>
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          <span className="rounded-full border border-line bg-surface px-2.5 py-1.5 text-[11px]">🎬 movie</span>
          <span className="rounded-full border border-accent bg-accent-soft px-2.5 py-1.5 text-[11px] font-semibold text-accent">
            🥾 trek
          </span>
          <span className="rounded-full border border-line bg-surface px-2.5 py-1.5 text-[11px]">🍜 food</span>
          <span className="rounded-full border border-line bg-surface px-2.5 py-1.5 text-[11px]">✈️ trip</span>
        </div>
        <p className="text-[11px] text-muted">tap a chip, name it, drop a date. that&rsquo;s the whole thing.</p>
      </div>
    ),
  },

  // 11 — feedback + greeting, last
  {
    title: 'that’s the whole app',
    body: (
      <>
        it&rsquo;s down there on scenes, always. if something&rsquo;s missing or annoying,
        say so &mdash; you can install this as an app anytime from the button up top, too.
        see you out there 👋
      </>
    ),
    visual: (
      <div className={frame}>
        <p className="mb-2 text-xs font-semibold">💡 this community needs a feature?</p>
        <div className="mb-2 min-h-10 rounded-lg border border-line bg-surface px-2.5 py-2 text-[11px] text-muted">
          what would make planning with your people less painful?
        </div>
        <div className="flex justify-end gap-2.5">
          <span className="text-[11px] text-muted">close</span>
          <span className="rounded-full bg-accent px-3 py-1.5 text-[10px] font-bold text-white">send</span>
        </div>
      </div>
    ),
  },
]
