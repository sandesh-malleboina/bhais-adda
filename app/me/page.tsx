'use client'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import AppShell, { useAdda } from '@/components/AppShell'
import AvatarUpload from '@/components/AvatarUpload'
import EmojiGrid from '@/components/EmojiGrid'
import DateTimeField from '@/components/DateTimeField'
import { Spinner } from '@/components/Spinner'
import { supabase } from '@/lib/supabase/browser'
import type { CommunityMember } from '@/lib/types'

const PinPicker = dynamic(() => import('@/components/PinPicker'), {
  ssr: false,
  loading: () => (
    <div className="grid h-64 place-items-center rounded-card border border-line bg-surface">
      <Spinner label="Loading map…" />
    </div>
  ),
})

export default function MePage() {
  return (
    <AppShell allowNoProfile allowNoCommunity>
      <MeView />
    </AppShell>
  )
}

function MeView() {
  const { userId, email, googleName, googlePhoto, profile, communities, reloadProfile, reloadCommunities } =
    useAdda()
  const router = useRouter()
  const isOnboarding = !profile

  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState<string | null>(null)
  const [emoji, setEmoji] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [lat, setLat] = useState<number | null>(null)
  const [lng, setLng] = useState<number | null>(null)
  const [area, setArea] = useState('')
  const [awayUntil, setAwayUntil] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showEmojis, setShowEmojis] = useState(false)

  // Prefill: existing profile if there is one, otherwise straight from Google.
  useEffect(() => {
    setName(profile?.display_name ?? googleName ?? '')
    setAvatar(profile?.avatar_url ?? googlePhoto ?? null)
    setEmoji(profile?.emoji ?? null)
    setStatus(profile?.status ?? '')
    setLat(profile?.lat ?? null)
    setLng(profile?.lng ?? null)
    setArea(profile?.area_label ?? '')
    setAwayUntil(profile?.away_until ?? '')
  }, [profile, googleName, googlePhoto])

  // The Save button is alive only while something actually differs from what's
  // stored — grey before you touch anything, grey again the moment it's saved.
  const dirty = isOnboarding
    ? name.trim().length > 0
    : name.trim() !== (profile?.display_name ?? '') ||
      avatar !== (profile?.avatar_url ?? null) ||
      emoji !== (profile?.emoji ?? null) ||
      status.trim() !== (profile?.status ?? '') ||
      lat !== (profile?.lat ?? null) ||
      lng !== (profile?.lng ?? null) ||
      area.trim() !== (profile?.area_label ?? '') ||
      awayUntil !== (profile?.away_until ?? '')

  const fallbackCenter = useMemo<[number, number]>(() => {
    const first = communities[0]
    return first ? [first.center_lat, first.center_lng] : [12.9716, 77.5946]
  }, [communities])

  async function save() {
    if (!name.trim()) {
      setError('Your name can’t be blank.')
      return
    }
    setSaving(true)
    setError(null)
    const { error: err } = await supabase.from('profiles').upsert({
      id: userId,
      display_name: name.trim(),
      avatar_url: avatar,
      emoji,
      status: status.trim() || null,
      lat,
      lng,
      area_label: area.trim() || null,
      away_until: awayUntil || null,
    })
    setSaving(false)
    if (err) {
      setError(err.message)
      return
    }
    await reloadProfile()
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
    if (isOnboarding) router.replace('/')
  }

  const [leaveFlow, setLeaveFlow] = useState<{
    communityId: string
    stage: 'deleting-confirm' | 'pick-successor'
    members: CommunityMember[]
  } | null>(null)

  async function leave(communityId: string, confirmed = false) {
    setError(null)
    // Sole member + leader: leaving deletes the whole community — say so before doing it.
    if (!confirmed) {
      const mine = communities.find((c) => c.id === communityId)
      if (mine?.role === 'leader') {
        const { count } = await supabase
          .from('memberships')
          .select('*', { count: 'exact', head: true })
          .eq('community_id', communityId)
        if ((count ?? 0) <= 1) {
          if (!window.confirm(`You're the only one in ${mine.name}. Leaving deletes it — plans and all. Sure?`)) return
        }
      }
    }
    const { data, error: err } = await supabase.rpc('leave_community', { p_community: communityId })
    if (err) {
      setError(err.message)
      return
    }
    if (data?.ok) {
      setLeaveFlow(null)
      await reloadCommunities()
      return
    }
    if (data?.reason === 'transfer_first') {
      // Leader with members: they must hand the community to someone on the way out.
      const { data: rows } = await supabase
        .from('community_members')
        .select('*')
        .eq('community_id', communityId)
      setLeaveFlow({
        communityId,
        stage: 'pick-successor',
        members: ((rows as CommunityMember[]) ?? []).filter((m) => m.user_id !== userId),
      })
    } else {
      setError('Couldn’t leave — try again.')
    }
  }

  async function leaveAndTransfer(communityId: string, successor: string) {
    setError(null)
    const { data, error: err } = await supabase.rpc('transfer_leadership', {
      p_community: communityId,
      p_new_leader: successor,
      p_leave: true,
    })
    if (err || !data?.ok) {
      setError(err?.message ?? 'Transfer failed — try again.')
      return
    }
    setLeaveFlow(null)
    await reloadCommunities()
  }

  async function deleteEverything() {
    await supabase.from('memberships').delete().eq('user_id', userId)
    await supabase.from('profiles').delete().eq('id', userId)
    await supabase.auth.signOut()
    window.location.href = '/signin'
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6">
      {isOnboarding ? (
        <div className="rounded-card border border-accent/30 bg-accent-soft p-4">
          <h1 className="font-semibold text-accent">Welcome in 👋</h1>
          <p className="mt-1 text-sm text-accent/90">
            Four things and you&apos;re done: your name, a picture, where you stay, and an optional
            status. Nothing else is ever asked for.
          </p>
        </div>
      ) : (
        <h1 className="text-xl font-semibold tracking-tight">You</h1>
      )}

      <section className="space-y-4 rounded-card border border-line bg-surface p-4">
        <AvatarUpload
          userId={userId}
          displayName={name || 'You'}
          avatarUrl={avatar}
          googlePhoto={googlePhoto}
          onChange={setAvatar}
        />

        <label className="block">
          <span className="text-sm font-medium">Name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="What the bhais call you"
            className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
          />
        </label>

        <div>
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Emoji on your pin</span>
            <button
              onClick={() => setShowEmojis((v) => !v)}
              className="text-sm text-accent hover:underline"
            >
              {showEmojis ? 'Done' : emoji ? `Change ${emoji}` : 'Pick one'}
            </button>
          </div>
          {showEmojis ? (
            <div className="mt-2">
              <EmojiGrid value={emoji} onChange={setEmoji} />
            </div>
          ) : (
            <p className="mt-1 text-xs text-muted">
              {emoji ? `${emoji} sits on top of your photo on the map.` : 'Optional. Sits on your photo.'}
            </p>
          )}
        </div>

        <label className="block">
          <span className="text-sm font-medium">Out of town?</span>
          <span className="mt-1 flex items-center gap-2">
            <DateTimeField
              type="date"
              value={awayUntil}
              onChange={setAwayUntil}
              ariaLabel="Away until"
            />
            {awayUntil ? (
              <button
                type="button"
                onClick={() => setAwayUntil('')}
                className="text-xs text-muted hover:text-ink"
              >
                I&apos;m back
              </button>
            ) : null}
          </span>
          <span className="mt-1 block text-xs text-muted">
            Optional. Till this date your pin dims and the bhais know not to count you in.
          </span>
        </label>

        <label className="block">
          <span className="flex items-center justify-between">
            <span className="text-sm font-medium">Status</span>
            {/* A real, in-voice value — not an empty field pretending to be
                filled in. Typing this counts as done same as anything else. */}
            <button
              type="button"
              onClick={() => setStatus('nah, keeping that to myself 🤐')}
              className="text-xs text-muted hover:text-ink"
            >
              nah, skip 🙅
            </button>
          </span>
          <input
            value={status}
            onChange={(e) => setStatus(e.target.value.slice(0, 140))}
            placeholder="Free this weekend / out of town till 12th / new job, no leaves"
            className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
          />
          <span className="mt-1 block text-xs text-muted">Optional · {140 - status.length} left</span>
          {/* Said at the exact moment someone could type the wrong thing, which
              is the only place a warning like this actually works. */}
          <span className="mt-2 block rounded-lg bg-accent-soft px-3 py-2 text-xs text-accent">
            No phone numbers, emails or anything private — everyone here already knows you and has
            your number. This is for &ldquo;free after 8&rdquo;, not contact details.
          </span>
        </label>
      </section>

      <section className="space-y-3 rounded-card border border-line bg-surface p-4">
        <div>
          <h2 className="text-sm font-medium">Where you stay</h2>
          <p className="text-xs text-muted">
            This is a permanent pin, not live location. Nothing tracks you.
          </p>
        </div>
        <PinPicker
          lat={lat}
          lng={lng}
          fallbackCenter={fallbackCenter}
          onChange={(nextLat, nextLng, suggested) => {
            setLat(nextLat)
            setLng(nextLng)
            if (suggested && !area.trim()) setArea(suggested)
          }}
        />
        <label className="block">
          <span className="flex items-center justify-between">
            <span className="text-sm font-medium">Area name</span>
            <button
              type="button"
              onClick={() => setArea("somewhere around, don't @ me 👀")}
              className="text-xs text-muted hover:text-ink"
            >
              nah, skip 🙅
            </button>
          </span>
          <input
            value={area}
            onChange={(e) => setArea(e.target.value)}
            placeholder="Indiranagar, Bengaluru"
            className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
          />
        </label>
      </section>

      {error ? <p className="text-sm text-down">{error}</p> : null}

      <div className="flex items-center gap-3">
        <button
          onClick={save}
          disabled={saving || !dirty}
          className={`rounded-full px-5 py-2.5 font-medium transition-colors ${
            dirty && !saving
              ? 'bg-accent text-white hover:opacity-90'
              : 'cursor-not-allowed bg-line text-muted'
          }`}
        >
          {saving ? 'Saving…' : isOnboarding ? 'Done, take me to the map' : dirty ? 'Save' : 'Saved'}
        </button>
        {saved ? <span className="text-sm text-up">Saved ✓</span> : null}
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-medium">Your communities</h2>
        {communities.length === 0 ? (
          <p className="rounded-card border border-line bg-surface p-4 text-sm text-muted">
            You&apos;re not in any community yet. Someone has to send you an invite link.
          </p>
        ) : (
          communities.map((community) => (
            <div
              key={community.id}
              className="flex items-center gap-3 rounded-card border border-line bg-surface p-3"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{community.name}</p>
                <p className="text-xs text-muted">
                  You&apos;re {community.role === 'leader' ? 'a leader' : 'a member'} here
                </p>
              </div>
              <Link href="/" className="rounded-full border border-line px-3 py-1.5 text-sm hover:bg-paper">
                Map
              </Link>
              <Link
                href={`/c/${community.slug}`}
                className="rounded-full border border-line px-3 py-1.5 text-sm hover:bg-paper"
              >
                Plans
              </Link>
              <button
                onClick={() => void leave(community.id)}
                className="rounded-full px-2 py-1.5 text-sm text-muted hover:text-down"
              >
                Leave
              </button>
            </div>
          ))
        )}
        {leaveFlow?.stage === 'pick-successor' ? (
          <div className="animate-rise space-y-2 rounded-card border border-line bg-surface p-3">
            <p className="text-sm font-medium">You&apos;re the leader — hand it to someone first</p>
            <p className="text-xs text-muted">Pick the next leader; you leave in the same step.</p>
            {leaveFlow.members.map((m) => (
              <button
                key={m.user_id}
                onClick={() => void leaveAndTransfer(leaveFlow.communityId, m.user_id)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-paper"
              >
                👑 <span className="truncate">{m.display_name}</span>
              </button>
            ))}
            <button onClick={() => setLeaveFlow(null)} className="text-xs text-muted hover:text-ink">
              Cancel — staying after all
            </button>
          </div>
        ) : null}
      </section>

      <section className="rounded-card border border-line bg-surface p-4">
        <h2 className="text-sm font-medium">Account</h2>
        <p className="mt-1 text-xs text-muted">Signed in as {email}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={async () => {
              await supabase.auth.signOut()
              window.location.href = '/signin'
            }}
            className="rounded-full border border-line px-3 py-1.5 text-sm hover:bg-paper"
          >
            Sign out
          </button>
          <DeleteButton onConfirm={deleteEverything} />
        </div>
      </section>
    </div>
  )
}

function DeleteButton({ onConfirm }: { onConfirm: () => Promise<void> }) {
  const [armed, setArmed] = useState(false)
  if (!armed) {
    return (
      <button onClick={() => setArmed(true)} className="rounded-full px-3 py-1.5 text-sm text-muted hover:text-down">
        Delete my profile
      </button>
    )
  }
  return (
    <span className="flex items-center gap-2 text-sm">
      <span className="text-muted">Removes your pin and leaves every community.</span>
      <button onClick={() => void onConfirm()} className="font-medium text-down">
        Delete
      </button>
      <button onClick={() => setArmed(false)} className="text-muted hover:text-ink">
        Cancel
      </button>
    </span>
  )
}
