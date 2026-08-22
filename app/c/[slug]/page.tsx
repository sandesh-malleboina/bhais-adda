'use client'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import AppShell, { Avatar, useAdda } from '@/components/AppShell'
import CommunitySwitcher from '@/components/CommunitySwitcher'
import EventCard from '@/components/EventCard'
import EventComposer, { type NewEvent } from '@/components/EventComposer'
import { Spinner } from '@/components/Spinner'
import { CardSkeletons } from '@/components/Skeleton'
import { supabase } from '@/lib/supabase/browser'
import { useRefetchOnFocus } from '@/lib/hooks'
import { hasPin, isThisWeekend, prettyDate, relativeDay, todayISO } from '@/lib/geo'
import type { EventRow, Ghoster, Rsvp } from '@/lib/types'
import { parseItems } from '@/lib/items'

export default function BoardPage() {
  const params = useParams<{ slug: string }>()
  const slug = params?.slug ?? null
  return (
    <AppShell activeSlug={slug}>
      <Board slug={slug} />
    </AppShell>
  )
}

type Tab = 'upcoming' | 'older'
type Sort = 'date' | 'top'

function Board({ slug }: { slug: string | null }) {
  const { userId, profile, communities, selectSlug, isAdmin } = useAdda()
  const community = useMemo(
    () => communities.find((c) => c.slug === slug) ?? null,
    [communities, slug]
  )

  const [events, setEvents] = useState<EventRow[]>([])
  const [rsvps, setRsvps] = useState<Record<string, Rsvp[]>>({})
  const [ghosters, setGhosters] = useState<Ghoster[]>([])
  const [myVotes, setMyVotes] = useState<Record<string, -1 | 1>>({})
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('upcoming')
  const [sort, setSort] = useState<Sort>('date')
  const [weekendOnly, setWeekendOnly] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)

  const myPin = profile && hasPin(profile) ? { lat: profile.lat as number, lng: profile.lng as number } : null

  useEffect(() => {
    if (slug) selectSlug(slug)
  }, [slug, selectSlug])

  const load = useCallback(async () => {
    if (!community) return
    setLoading(true)
    // Read the table, not events_with_author. That view was created before
    // migration 001 added venue/link/pay_link/photos_link/edited_at, and
    // Postgres freezes `e.*` at creation time — so the view has never carried
    // those columns. Every extras chip was therefore invisible, and opening a
    // plan to edit it loaded them as undefined and wrote null straight back
    // over whatever was there. Reading the table cannot go stale that way.
    // (migrations/004 recreates the view too, for anyone still using it.)
    const { data: rows } = await supabase
      .from('events')
      .select('*')
      .eq('community_id', community.id)
      .order('starts_on', { ascending: false })
      .limit(300)

    const bare = (rows as Omit<EventRow, 'author_name' | 'author_avatar'>[]) ?? []

    // The author's name and photo used to come from the view's join. events
    // .author_id references auth.users rather than profiles, so there is no
    // foreign key for Supabase to embed across — hence a second lookup.
    const authorIds = [...new Set(bare.map((e) => e.author_id))]
    const authors = authorIds.length
      ? ((
          await supabase.from('profiles').select('id, display_name, avatar_url').in('id', authorIds)
        ).data ?? [])
      : []
    const byId = new Map(authors.map((a) => [a.id, a]))

    const list: EventRow[] = bare.map((e) => ({
      ...e,
      author_name: byId.get(e.author_id)?.display_name ?? null,
      author_avatar: byId.get(e.author_id)?.avatar_url ?? null,
    }))
    setEvents(list)

    if (list.length > 0) {
      const ids = list.map((e) => e.id)
      // .catch → empty: these tables arrive with migration 001, and the board
      // should degrade to plain cards rather than an error screen without them.
      const [votes, attendance] = await Promise.all([
        supabase.from('event_votes').select('event_id, value').eq('user_id', userId).in('event_id', ids)
          .then((r) => r.data ?? [], () => []),
        supabase.from('event_rsvps_with_profile').select('*').in('event_id', ids)
          .then((r) => r.data ?? [], () => []),
      ])
      const voteMap: Record<string, -1 | 1> = {}
      for (const v of votes) voteMap[v.event_id as string] = v.value as -1 | 1
      setMyVotes(voteMap)
      const rsvpMap: Record<string, Rsvp[]> = {}
      for (const r of attendance as Rsvp[]) (rsvpMap[r.event_id] ??= []).push(r)
      setRsvps(rsvpMap)
    } else {
      setMyVotes({})
      setRsvps({})
    }

    const { data: ghost } = await supabase
      .from('community_ghosters')
      .select('*')
      .eq('community_id', community.id)
      .order('ghost_count', { ascending: false })
      .limit(5)
      .then((r) => r, () => ({ data: null }))
    setGhosters((ghost as Ghoster[]) ?? [])
    setLoading(false)
  }, [community, userId])

  useEffect(() => {
    void load()
  }, [load])

  useRefetchOnFocus(load)

  /**
   * The legacy single-purpose columns are written alongside `links`, so a
   * rollback (or a client still running the previous build) keeps working. The
   * first link of each kind wins, which is what those columns could hold anyway.
   */
function legacyMirror(items: NewEvent['items']) {
    const firstUrl = (kind: string) => items.find((i) => i.kind === kind)?.url ?? null
    const place = items.find((i) => i.kind === 'place')
    return {
      // Kept in step so a rollback, or a client on the previous build, still
      // shows something rather than an empty plan.
      venue: place?.label ?? null,
      link: firstUrl('video') ?? firstUrl('music') ?? firstUrl('ticket') ?? null,
      pay_link: firstUrl('pay'),
      photos_link: firstUrl('photos'),
      links: items.filter((i) => i.url).map((i) => ({ kind: i.kind, url: i.url })),
    }
  }

  /** True when the failure is "this database has no such column yet". */
  function missingColumn(message: string, column: string): boolean {
    return new RegExp(column, 'i').test(message) && /(column|schema cache)/i.test(message)
  }

  async function post(draft: NewEvent): Promise<string | null> {
    if (!community) return 'No community selected.'
    // Narrowed here so the closure below doesn't have to re-check it.
    const communityId = community.id
    const { items, ...rest } = draft
    const mirror = legacyMirror(items)
    const full = { ...rest, ...mirror, items }
    // Each fallback drops one column the database might not have yet, rather
    // than failing the save. What survives is re-derived on read by
    // itemsFromLegacy, so a plan is never lost — only some of its detail.
    const withoutItems = { ...rest, ...mirror }
    const withoutLinks = { ...rest, ...mirror, links: undefined }

    async function write(payload: Record<string, unknown>) {
      if (editing) {
        return supabase
          .from('events')
          .update({ ...payload, edited_at: new Date().toISOString() })
          .eq('id', editing)
      }
      return supabase.from('events').insert({
        community_id: communityId,
        author_id: userId,
        ...payload,
      })
    }

    let { error } = await write(full)
    if (error && missingColumn(error.message, 'items')) {
      ;({ error } = await write(withoutItems))
    }
    if (error && missingColumn(error.message, 'links')) {
      ;({ error } = await write(withoutLinks))
    }
    if (error) return error.message
    if (editing) setEditing(null)
    await load()
    return null
  }

  async function vote(eventId: string, value: 1 | -1) {
    const current = myVotes[eventId]
    if (current === value) {
      setMyVotes((prev) => {
        const next = { ...prev }
        delete next[eventId]
        return next
      })
      await supabase.from('event_votes').delete().eq('event_id', eventId).eq('user_id', userId)
    } else {
      setMyVotes((prev) => ({ ...prev, [eventId]: value }))
      await supabase
        .from('event_votes')
        .upsert({ event_id: eventId, user_id: userId, value }, { onConflict: 'event_id,user_id' })
    }
    await load()
  }

  async function come(eventId: string): Promise<string | null> {
    const { error } = await supabase.from('event_rsvps').insert({ event_id: eventId, user_id: userId })
    if (error) {
      if (error.message.includes('does not exist')) return 'Run migration 001 first (SETUP.md).'
      return 'Couldn’t save that — try again.'
    }
    await load()
    return null
  }

  async function ghostToggle(eventId: string, targetUser: string, ghosted: boolean) {
    // Optimistic — the checkbox should feel instant.
    setRsvps((prev) => ({
      ...prev,
      [eventId]: (prev[eventId] ?? []).map((r) =>
        r.user_id === targetUser ? { ...r, ghosted } : r
      ),
    }))
    await supabase
      .from('event_rsvps')
      .update({ ghosted })
      .eq('event_id', eventId)
      .eq('user_id', targetUser)
    await load()
  }

  /**
   * Taking one item off a plan. Optimistic, then persisted — same write path as
   * everything else, so the column fallback applies here too.
   */
  async function removeItem(eventId: string, itemId: string) {
    const target = events.find((e) => e.id === eventId)
    if (!target) return
    const next = parseItems(target.items).filter((i) => i.id !== itemId)
    setEvents((prev) => prev.map((e) => (e.id === eventId ? { ...e, items: next } : e)))
    const { error } = await supabase.from('events').update({ items: next }).eq('id', eventId)
    if (error && !missingColumn(error.message, 'items')) await load()
  }

  async function remove(eventId: string) {
    setEvents((prev) => prev.filter((e) => e.id !== eventId))
    await supabase.from('events').delete().eq('id', eventId)
    await load()
  }

  const today = todayISO()
  const { upcoming, older } = useMemo(() => {
    let up = events.filter((e) => e.starts_on >= today)
    if (weekendOnly) up = up.filter((e) => isThisWeekend(e.starts_on))
    const old = events.filter((e) => e.starts_on < today)
    up.sort((a, b) =>
      sort === 'top'
        ? b.ups - b.downs - (a.ups - a.downs) || a.starts_on.localeCompare(b.starts_on)
        : a.starts_on.localeCompare(b.starts_on)
    )
    old.sort((a, b) => b.starts_on.localeCompare(a.starts_on))
    return { upcoming: up, older: old }
  }, [events, today, sort, weekendOnly])

  if (!community) {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <div className="text-5xl">🤔</div>
        <h1 className="mt-4 text-lg font-semibold">You&apos;re not in that community</h1>
        <p className="mt-2 text-sm text-muted">
          Either the link is wrong or nobody has invited you to it.
        </p>
        <Link href="/" className="mt-6 inline-block text-sm text-accent underline">
          Back to your map
        </Link>
      </div>
    )
  }

  const shown = tab === 'upcoming' ? upcoming : older

  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 py-5">
      <div className="flex items-center gap-3">
        <CommunitySwitcher
          communities={communities}
          value={community.slug}
          onChange={(next) => {
            window.location.href = `/c/${next}`
          }}
        />
        <span className="text-sm text-muted">what&apos;s the plan?</span>
      </div>

      <EventComposer
        key={editing ? 'hidden' : 'composer'}
        meId={userId}
        mapCenter={[community.center_lat, community.center_lng]}
        myPin={myPin}
        onPost={post}
      />

      {ghosters.length > 0 ? <GhosterBoard ghosters={ghosters} /> : null}

      <div className="flex flex-wrap items-center gap-y-1 border-b border-line">
        <span className="relative flex">
          {(['upcoming', 'older'] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`w-32 px-2 py-2 text-sm transition-colors ${
                tab === t ? 'font-medium text-accent' : 'text-muted hover:text-ink'
              }`}
            >
              {t === 'upcoming' ? `up next (${upcoming.length})` : `the lore (${older.length})`}
            </button>
          ))}
          <span
            aria-hidden
            className="ink-bar absolute -bottom-px left-0 h-0.5 w-32 bg-accent"
            style={{ transform: `translateX(${tab === 'older' ? '100%' : '0%'})` }}
          />
        </span>
        {tab === 'upcoming' ? (
          <span className="flex w-full items-center gap-1 pb-1 sm:ml-auto sm:w-auto sm:pb-0">
            <button
              onClick={() => setWeekendOnly((v) => !v)}
              className={`rounded-full px-3 py-1 text-xs transition-colors ${
                weekendOnly ? 'bg-accent-soft font-medium text-accent' : 'text-muted hover:text-ink'
              }`}
            >
              this weekend
            </button>
            <button
              onClick={() => setSort((s) => (s === 'date' ? 'top' : 'date'))}
              className="rounded-full px-3 py-1 text-xs text-muted hover:text-ink"
            >
              {sort === 'date' ? 'sort by top' : 'sort by date'}
            </button>
          </span>
        ) : null}
      </div>

      {loading ? (
        <CardSkeletons />
      ) : shown.length === 0 ? (
        <p className="rounded-card border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
          {tab === 'upcoming'
            ? 'board’s dead 💀 tap a chip and start something.'
            : 'no lore yet.'}
        </p>
      ) : (
        <div className="space-y-3">
          {shown.map((event, i) => {
            const firstOfDay =
              tab === 'upcoming' && sort === 'date' &&
              (i === 0 || shown[i - 1].starts_on !== event.starts_on)
            const header = firstOfDay ? (
              <div key={`day-${event.starts_on}`} className="flex items-center gap-2 pt-1 text-[11px] uppercase tracking-widest text-muted">
                <span>{prettyDate(event.starts_on)} · {relativeDay(event.starts_on)}</span>
                <span className="h-px flex-1 bg-line" aria-hidden />
              </div>
            ) : null
            const card = editing === event.id ? (
              <EventComposer
                key={event.id}
                initial={event}
                meId={userId}
                mapCenter={[community.center_lat, community.center_lng]}
                myPin={myPin}
                onPost={post}
                onCancel={() => setEditing(null)}
              />
            ) : (
              <div key={event.id} className="stagger-in" style={{ '--i': Math.min(i, 8) } as React.CSSProperties}>
              <EventCard
                event={event}
                rsvps={rsvps[event.id] ?? []}
                myVote={myVotes[event.id] ?? 0}
                meId={userId}
                myPin={myPin}
                canDelete={event.author_id === userId || community.role === 'leader' || isAdmin}
                canEdit={event.author_id === userId}
                past={tab === 'older'}
                onVote={(value) => void vote(event.id, value)}
                onDelete={() => void remove(event.id)}
                onEdit={() => setEditing(event.id)}
                onCome={() => come(event.id)}
                onGhostToggle={(u, g) => void ghostToggle(event.id, u, g)}
                onRemoveItem={(itemId) => void removeItem(event.id, itemId)}
              />
              </div>
            )
            return header ? [header, card] : card
          })}
        </div>
      )}

      <FeedbackBox communityId={community.id} userId={userId} />
    </div>
  )
}

function GhosterBoard({ ghosters }: { ghosters: Ghoster[] }) {
  const medals = ['🥇', '🥈', '🥉']
  return (
    <div className="animate-rise rounded-card border border-line bg-surface p-3">
      <p className="text-sm font-semibold">👻 Ghosters</p>
      <p className="text-xs text-muted">Said they&apos;re coming. Never showed.</p>
      <div className="mt-2 space-y-1.5">
        {ghosters.map((g, i) => (
          <div
            key={g.user_id}
            className={`flex items-center gap-2 rounded-lg text-sm ${i === 0 ? 'gold-border px-2 py-1.5' : ''}`}
          >
            <span className="w-5 text-center">{medals[i] ?? '·'}</span>
            <Avatar profile={g} size={22} />
            <span className="min-w-0 flex-1 truncate">{g.display_name ?? 'Someone'}</span>
            <span className="text-xs text-muted">
              ghosted ×{g.ghost_count}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function FeedbackBox({ communityId, userId }: { communityId: string; userId: string }) {
  const [open, setOpen] = useState(false)
  const [body, setBody] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'failed'>('idle')

  async function send() {
    if (body.trim().length < 3) return
    setState('busy')
    const { error } = await supabase.from('feedback').insert({
      author_id: userId,
      community_id: communityId,
      body: body.trim(),
    })
    if (error) {
      setState('failed')
      return
    }
    setBody('')
    setState('sent')
    setTimeout(() => {
      setState('idle')
      setOpen(false)
    }, 1800)
  }

  return (
    <div className="pt-2 text-center">
      {open ? (
        <div className="animate-rise space-y-2 rounded-card border border-line bg-surface p-3 text-left">
          <p className="text-sm font-medium">💡 this community needs a feature?</p>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value.slice(0, 1000))}
            placeholder="what would make planning with your people less painful?"
            rows={3}
            autoFocus
            className="w-full resize-y rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
          />
          <div className="flex items-center justify-end gap-2">
            {state === 'sent' ? <span className="text-xs text-up">Sent 🙏</span> : null}
            {state === 'failed' ? <span className="text-xs text-down">Didn&apos;t go through — try again.</span> : null}
            <button onClick={() => setOpen(false)} className="rounded-full px-3 py-1.5 text-sm text-muted hover:text-ink">
              Close
            </button>
            <button
              onClick={send}
              disabled={state === 'busy' || body.trim().length < 3}
              className="rounded-full bg-accent px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            >
              {state === 'busy' ? 'Sending…' : 'Send'}
            </button>
          </div>
        </div>
      ) : (
        <button onClick={() => setOpen(true)} className="text-xs text-muted transition-colors hover:text-accent">
          💡 this community needs a feature? Tell us
        </button>
      )}
    </div>
  )
}
