'use client'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import AppShell, { useAdda } from '@/components/AppShell'
import CommunitySwitcher from '@/components/CommunitySwitcher'
import EventCard from '@/components/EventCard'
import EventComposer, { type NewEvent } from '@/components/EventComposer'
import { Spinner } from '@/components/Spinner'
import { supabase } from '@/lib/supabase/browser'
import { todayISO } from '@/lib/geo'
import type { EventRow } from '@/lib/types'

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
  const { userId, communities, selectSlug } = useAdda()
  const community = useMemo(
    () => communities.find((c) => c.slug === slug) ?? null,
    [communities, slug]
  )

  const [events, setEvents] = useState<EventRow[]>([])
  const [myVotes, setMyVotes] = useState<Record<string, -1 | 1>>({})
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('upcoming')
  const [sort, setSort] = useState<Sort>('date')

  useEffect(() => {
    if (slug) selectSlug(slug)
  }, [slug, selectSlug])

  const load = useCallback(async () => {
    if (!community) return
    setLoading(true)
    const { data: rows } = await supabase
      .from('events_with_author')
      .select('*')
      .eq('community_id', community.id)
      .order('starts_on', { ascending: false })
      .limit(300)

    const list = (rows as EventRow[]) ?? []
    setEvents(list)

    if (list.length > 0) {
      const { data: votes } = await supabase
        .from('event_votes')
        .select('event_id, value')
        .eq('user_id', userId)
        .in('event_id', list.map((e) => e.id))
      const map: Record<string, -1 | 1> = {}
      for (const v of votes ?? []) map[v.event_id as string] = v.value as -1 | 1
      setMyVotes(map)
    } else {
      setMyVotes({})
    }
    setLoading(false)
  }, [community, userId])

  useEffect(() => {
    void load()
  }, [load])

  async function post(draft: NewEvent): Promise<string | null> {
    if (!community) return 'No community selected.'
    const { error } = await supabase.from('events').insert({
      community_id: community.id,
      author_id: userId,
      kind: draft.kind,
      title: draft.title,
      description: draft.description,
      starts_on: draft.starts_on,
      starts_at: draft.starts_at,
    })
    if (error) return error.message
    await load()
    return null
  }

  async function vote(eventId: string, value: 1 | -1) {
    const current = myVotes[eventId]
    // Same arrow again undoes it; the other arrow flips it.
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

  async function remove(eventId: string) {
    setEvents((prev) => prev.filter((e) => e.id !== eventId))
    await supabase.from('events').delete().eq('id', eventId)
    await load()
  }

  const today = todayISO()
  const { upcoming, older } = useMemo(() => {
    const up = events.filter((e) => e.starts_on >= today)
    const old = events.filter((e) => e.starts_on < today)
    up.sort((a, b) =>
      sort === 'top'
        ? b.ups - b.downs - (a.ups - a.downs) || a.starts_on.localeCompare(b.starts_on)
        : a.starts_on.localeCompare(b.starts_on)
    )
    old.sort((a, b) => b.starts_on.localeCompare(a.starts_on))
    return { upcoming: up, older: old }
  }, [events, today, sort])

  if (!community) {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <div className="text-5xl">🤔</div>
        <h1 className="mt-4 text-lg font-semibold">You&apos;re not in that adda</h1>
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

      <EventComposer onPost={post} />

      <div className="flex items-center gap-1 border-b border-line">
        {(['upcoming', 'older'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              tab === t
                ? 'border-accent font-medium text-accent'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {t === 'upcoming' ? `Upcoming (${upcoming.length})` : `Older (${older.length})`}
          </button>
        ))}
        {tab === 'upcoming' ? (
          <button
            onClick={() => setSort((s) => (s === 'date' ? 'top' : 'date'))}
            className="ml-auto rounded-full px-3 py-1 text-xs text-muted hover:text-ink"
          >
            {sort === 'date' ? 'Sort by top' : 'Sort by date'}
          </button>
        ) : null}
      </div>

      {loading ? (
        <div className="py-8">
          <Spinner label="Loading plans…" />
        </div>
      ) : shown.length === 0 ? (
        <p className="rounded-card border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
          {tab === 'upcoming'
            ? 'Nothing planned. Tap a chip above and start something.'
            : 'Nothing has happened yet.'}
        </p>
      ) : (
        <div className="space-y-3">
          {shown.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              myVote={myVotes[event.id] ?? 0}
              canDelete={event.author_id === userId || community.role === 'leader'}
              past={tab === 'older'}
              onVote={(value) => void vote(event.id, value)}
              onDelete={() => void remove(event.id)}
            />
          ))}
        </div>
      )}
    </div>
  )
}
