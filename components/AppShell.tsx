'use client'
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { isConfigured, supabase } from '@/lib/supabase/browser'
import {
  recallCommunity,
  rememberCommunity,
  useIsAdmin,
  useMyCommunities,
  useProfile,
  useSession,
} from '@/lib/hooks'
import { useInstallable } from '@/lib/installable'
import { hasSeenLocally, markSeenLocally } from '@/lib/onboarding'
import { isProfileComplete } from '@/lib/profile'
import type { MyCommunity, Profile } from '@/lib/types'
import CommunitySwitcher from './CommunitySwitcher'
import InstallApp from './InstallApp'
import NotificationBell from './NotificationBell'
import OnboardingDeck from './onboarding/OnboardingDeck'
import { FullPage } from './Spinner'
import ThemeToggle from './ThemeToggle'

type Adda = {
  userId: string
  email: string
  /** Straight from the Google account, used to prefill onboarding. */
  googleName: string | null
  googlePhoto: string | null
  profile: Profile | null
  communities: MyCommunity[]
  isAdmin: boolean
  adminLoading: boolean
  /** Shared by the map and the board so switching in one place sticks in the other. */
  selected: MyCommunity | null
  selectSlug: (slug: string) => void
  reloadProfile: () => Promise<void>
  reloadCommunities: () => Promise<void>
}

const AddaContext = createContext<Adda | null>(null)

export function useAdda(): Adda {
  const ctx = useContext(AddaContext)
  if (!ctx) throw new Error('useAdda must be used inside <AppShell>')
  return ctx
}

type Props = {
  children: React.ReactNode
  /** /me needs to render before a profile exists, so it opts out of the redirect. */
  allowNoProfile?: boolean
  /** Pages that still make sense with zero memberships opt out of the dead end. */
  allowNoCommunity?: boolean
  activeSlug?: string | null
}

export default function AppShell({
  children,
  allowNoProfile = false,
  allowNoCommunity = false,
  activeSlug = null,
}: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const { user, loading } = useSession()
  const {
    profile,
    loading: profileLoading,
    error: profileError,
    reload: reloadProfile,
  } = useProfile(user?.id)
  // isAdmin has to be resolved first: it widens which communities are visible.
  const { isAdmin, loading: adminLoading } = useIsAdmin(user?.id)
  const {
    communities,
    loading: commLoading,
    error: commError,
    reload: reloadCommunities,
  } = useMyCommunities(user?.id, isAdmin)
  const [slug, setSlug] = useState<string | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  // Seeded from this device so a missing onboarded_at column (pre-migration)
  // doesn't reopen the deck on every navigation — see lib/onboarding.ts.
  const [localSeen, setLocalSeen] = useState(false)
  useEffect(() => {
    if (user) setLocalSeen(hasSeenLocally(user.id))
  }, [user])
  // Single shared instance — the header icon and the onboarding deck's last
  // card both need to react to the same `beforeinstallprompt` event, and
  // that event only ever fires once per page load. See InstallApp.tsx.
  const installable = useInstallable()

  // Resolve which community is active: the page's own slug wins, then ?c=,
  // then whatever was used last, then simply the first one.
  useEffect(() => {
    if (communities.length === 0) return
    const known = (candidate: string | null) =>
      candidate && communities.some((c) => c.slug === candidate) ? candidate : null
    const fromUrl = known(new URLSearchParams(window.location.search).get('c'))
    const pick =
      known(activeSlug) ?? fromUrl ?? known(recallCommunity()) ?? communities[0].slug
    setSlug(pick)
  }, [communities, activeSlug])

  const selectSlug = useCallback((next: string) => {
    setSlug(next)
    rememberCommunity(next)
  }, [])

  useEffect(() => {
    if (loading || user) return
    router.replace(`/signin?next=${encodeURIComponent(pathname)}`)
  }, [loading, user, router, pathname])

  useEffect(() => {
    if (loading || profileLoading || !user || allowNoProfile) return
    if (!profile) router.replace('/me?onboarding=1')
  }, [loading, profileLoading, user, profile, allowNoProfile, router])

  const dataError = profileError ?? commError

  if (!isConfigured) return <SetupNotice />
  if (dataError) return <LoadFailed message={dataError} />
  if (loading || !user) return <FullPage label="one sec…" />
  if (profileLoading || commLoading) return <SlowLoad label="loading your communities…" />
  if (!profile && !allowNoProfile) return <SlowLoad label="setting you up…" />

  const ctx: Adda = {
    userId: user.id,
    email: user.email ?? '',
    googleName: (user.user_metadata?.full_name as string | undefined) ?? null,
    googlePhoto: (user.user_metadata?.avatar_url as string | undefined) ?? null,
    profile,
    communities,
    isAdmin,
    adminLoading,
    selected: communities.find((c) => c.slug === slug) ?? communities[0] ?? null,
    selectSlug,
    reloadProfile,
    reloadCommunities,
  }

  const noCommunities = communities.length === 0
  // undefined (column doesn't exist yet) and null (exists, not done) both
  // mean "show the deck" — only a real timestamp, or the local fallback,
  // counts as seen.
  const needsOnboarding = Boolean(profile) && profile?.onboarded_at == null && !localSeen

  function closeDeck() {
    if (user) markSeenLocally(user.id)
    setLocalSeen(true)
    setHelpOpen(false)
    void reloadProfile()
  }

  return (
    <AddaContext.Provider value={ctx}>
      <div className="flex min-h-dvh flex-col">
        <NavBar
          userId={user.id}
          profile={profile}
          communities={communities}
          activeSlug={slug}
          isAdmin={isAdmin}
          onSelectCommunity={selectSlug}
          reloadProfile={reloadProfile}
          onHelp={() => setHelpOpen(true)}
          installable={installable}
        />
        <main className="flex-1 pb-14 sm:pb-0">
          {noCommunities && !allowNoCommunity ? <NoInviteYet email={ctx.email} /> : children}
        </main>
        <BottomNav communities={communities} activeSlug={slug} isAdmin={isAdmin} />
      </div>
      {needsOnboarding || helpOpen ? (
        <OnboardingDeck
          userId={user.id}
          dismissible={!needsOnboarding}
          onClose={closeDeck}
          installable={installable}
        />
      ) : null}
    </AddaContext.Provider>
  )
}

function NavBar({
  userId,
  profile,
  communities,
  activeSlug,
  isAdmin,
  onSelectCommunity,
  reloadProfile,
  onHelp,
  installable,
}: {
  userId: string
  profile: Profile | null
  communities: MyCommunity[]
  activeSlug: string | null
  isAdmin: boolean
  onSelectCommunity: (slug: string) => void
  reloadProfile: () => Promise<void>
  onHelp: () => void
  installable: ReturnType<typeof useInstallable>
}) {
  const pathname = usePathname()
  const boardSlug = activeSlug ?? communities[0]?.slug ?? null
  const tabs: { href: string; label: string; match: (p: string) => boolean }[] = [
    { href: '/', label: 'map', match: (p: string) => p === '/' },
    ...(boardSlug
      ? [{ href: `/c/${boardSlug}`, label: 'scenes', match: (p: string) => p.startsWith('/c/') }]
      : []),
    ...(isAdmin ? [{ href: '/admin', label: 'admin', match: (p: string) => p === '/admin' }] : []),
  ]

  return (
    <header className="sticky top-0 z-[600] border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-3">
        {/* Wordmark hides on phones so the community picker gets the room. */}
        <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="where to ?">
          {/* Centring flex items centres their boxes, not their glyphs: uppercase
              text has no descenders, so its ink sits above its box centre while the
              bike fills its own. Measured at 2.69px out at these sizes; 0.09em keeps
              the correction proportional if the bike ever changes size again.
              Calibrated against Apple Color Emoji, which is what we design on. */}
          <span aria-hidden className="block -translate-y-[0.09em] text-[28px] leading-none">🚲</span>
          <span className="hidden text-base font-extrabold uppercase leading-none tracking-[0.18em] sm:inline">
            Where to ?
          </span>
        </Link>

        <CommunitySwitcher
          communities={communities}
          value={activeSlug ?? ''}
          onChange={onSelectCommunity}
        />

        <span className="flex-1" />

        <nav className="hidden items-center gap-1 sm:flex">
          {tabs.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className={`rounded-full px-3 py-1.5 text-sm transition-colors ${
                t.match(pathname)
                  ? 'bg-accent-soft font-medium text-accent'
                  : 'text-muted hover:bg-paper hover:text-ink'
              }`}
            >
              {t.label}
            </Link>
          ))}
        </nav>

        <NotificationBell
          userId={userId}
          communities={communities}
          seenAt={profile?.notifications_seen_at ?? profile?.created_at ?? new Date(0).toISOString()}
          onSeen={() => void reloadProfile()}
        />

        {/* Replays the first-login card deck on demand — the only way back
            into it once the one free showing has already happened. */}
        <button
          onClick={onHelp}
          aria-label="Show the intro cards again"
          title="Show the intro cards again"
          className="grid size-8 place-items-center rounded-full border border-line text-xs font-bold text-muted transition-colors hover:border-accent hover:text-accent"
        >
          ?
        </button>

        {/* Self-hides once installed, or on a browser with no install path at
            all — nothing extra needed to satisfy "not there if downloaded". */}
        <InstallApp tone="icon" installable={installable} />

        <ThemeToggle />

        <Link
          href="/me"
          aria-label={isProfileComplete(profile) ? 'Your profile' : 'Your profile — still needs a few things'}
          title={isProfileComplete(profile) ? undefined : "you've still got a few things to fill in"}
          className={`relative shrink-0 rounded-full transition-shadow ${
            pathname === '/me' ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''
          }`}
        >
          <Avatar profile={profile} size={32} />
          {!isProfileComplete(profile) ? (
            <span
              aria-hidden
              className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-surface bg-down"
            />
          ) : null}
        </Link>
      </div>
    </header>
  )
}

function BottomNav({
  communities,
  activeSlug,
  isAdmin,
}: {
  communities: MyCommunity[]
  activeSlug: string | null
  isAdmin: boolean
}) {
  const pathname = usePathname()
  const boardSlug = activeSlug ?? communities[0]?.slug ?? null
  const items: { href: string; label: string; icon: string; active: boolean }[] = [
    { href: '/', label: 'map', icon: '🗺️', active: pathname === '/' },
    ...(boardSlug
      ? [{ href: `/c/${boardSlug}`, label: 'scenes', icon: '📋', active: pathname.startsWith('/c/') }]
      : []),
    ...(isAdmin
      ? [{ href: '/admin', label: 'admin', icon: '🔑', active: pathname === '/admin' }]
      : []),
  ]

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-[650] border-t border-line bg-surface/95 backdrop-blur sm:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto flex h-14 max-w-md items-stretch">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${
              item.active ? 'font-semibold text-accent' : 'text-muted'
            }`}
          >
            <span className={`text-lg leading-none transition-transform ${item.active ? 'scale-110' : ''}`} aria-hidden>
              {item.icon}
            </span>
            {item.label}
          </Link>
        ))}
      </div>
    </nav>
  )
}

export function Avatar({
  profile,
  size = 40,
}: {
  profile: { display_name?: string | null; avatar_url?: string | null } | null
  size?: number
}) {
  const initial = (profile?.display_name ?? '?').trim().charAt(0).toUpperCase() || '?'
  if (profile?.avatar_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={profile.avatar_url}
        alt=""
        width={size}
        height={size}
        className="rounded-full border border-line object-cover"
        style={{ width: size, height: size }}
      />
    )
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-accent-soft font-semibold text-accent"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {initial}
    </span>
  )
}

function NoInviteYet({ email }: { email: string }) {
  return (
    <div className="mx-auto grid max-w-md gap-4 px-6 py-20 text-center">
      <div className="text-5xl">🚪</div>
      <h1 className="text-xl font-semibold">
        you&apos;re signed in, but no one&apos;s pulled you in yet
      </h1>
      <p className="text-sm text-muted">
        where to ? has no sign-up. A community leader has to send you a personal invite link, and
        opening that link is the only way in. Ask whoever told you about this for their link.
      </p>
      <p className="text-xs text-muted">
        Signed in as {email}.{' '}
        <button
          className="underline hover:text-ink"
          onClick={async () => {
            await supabase.auth.signOut()
            window.location.href = '/signin'
          }}
        >
          sign out
        </button>
      </p>
    </div>
  )
}

function SetupNotice() {
  return (
    <div className="mx-auto max-w-lg px-6 py-16">
      <h1 className="text-lg font-semibold">Almost there — Supabase isn&apos;t wired up yet</h1>
      <p className="mt-3 text-sm text-muted">
        Create <code className="rounded bg-surface px-1 py-0.5">.env.local</code> in the project root
        with these two values from your Supabase dashboard (Settings → API), then restart{' '}
        <code className="rounded bg-surface px-1 py-0.5">npm run dev</code>:
      </p>
      <pre className="mt-4 overflow-x-auto rounded-card border border-line bg-surface p-4 text-xs">
{`NEXT_PUBLIC_SUPABASE_URL=https://YOUR-REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
SUPER_ADMIN_EMAILS=you@gmail.com`}
      </pre>
      <p className="mt-4 text-sm text-muted">
        The full walkthrough is in <code className="rounded bg-surface px-1 py-0.5">SPEC.md</code>{' '}
        under “Setup checklist”.
      </p>
    </div>
  )
}

/**
 * A spinner that admits defeat. Whatever the underlying cause, an endless
 * spinner tells the user nothing — after a few seconds this offers a way out
 * and something to report.
 */
function SlowLoad({ label }: { label: string }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 6000)
    return () => clearTimeout(timer)
  }, [])

  if (!slow) return <FullPage label={label} />

  return (
    <div className="mx-auto grid max-w-sm gap-3 px-6 py-24 text-center">
      <div className="text-4xl">🐌</div>
      <h1 className="font-semibold">this is taking forever ngl</h1>
      <p className="text-sm text-muted">
        Still stuck on “{label}”. Usually a reload fixes it. If it keeps happening, your Supabase
        project may be paused — open its dashboard and resume it.
      </p>
      <div className="flex justify-center gap-2">
        <button
          onClick={() => window.location.reload()}
          className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white"
        >
          reload
        </button>
        <button
          onClick={async () => {
            await supabase.auth.signOut()
            window.location.href = '/signin'
          }}
          className="rounded-full border border-line px-4 py-2 text-sm hover:bg-paper"
        >
          sign out
        </button>
      </div>
    </div>
  )
}

function LoadFailed({ message }: { message: string }) {
  return (
    <div className="mx-auto grid max-w-md gap-3 px-6 py-24 text-center">
      <div className="text-4xl">😕</div>
      <h1 className="font-semibold">that won&apos;t load</h1>
      <p className="text-sm text-muted">The database said:</p>
      <pre className="overflow-x-auto rounded-card border border-line bg-surface p-3 text-left text-xs">
        {message}
      </pre>
      <div className="flex justify-center gap-2">
        <button
          onClick={() => window.location.reload()}
          className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white"
        >
          try again
        </button>
        <button
          onClick={async () => {
            await supabase.auth.signOut()
            window.location.href = '/signin'
          }}
          className="rounded-full border border-line px-4 py-2 text-sm hover:bg-paper"
        >
          sign out
        </button>
      </div>
    </div>
  )
}
