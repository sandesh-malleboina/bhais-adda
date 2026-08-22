'use client'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useState } from 'react'
import AppShell, { Avatar, useAdda } from '@/components/AppShell'
import { Spinner } from '@/components/Spinner'
import { supabase } from '@/lib/supabase/browser'
import { slugify } from '@/lib/geo'
import type { CommunityMember, MyCommunity } from '@/lib/types'

type FeedbackRow = {
  id: string
  body: string
  created_at: string
  author_id: string | null
}

const PinPicker = dynamic(() => import('@/components/PinPicker'), {
  ssr: false,
  loading: () => (
    <div className="grid h-64 place-items-center rounded-card border border-line bg-surface">
      <Spinner />
    </div>
  ),
})

export default function AdminPage() {
  return (
    <AppShell allowNoCommunity>
      <AdminView />
    </AppShell>
  )
}

function AdminView() {
  const { userId, email, isAdmin, adminLoading, communities, reloadCommunities } = useAdda()

  if (adminLoading) {
    return (
      <div className="grid place-items-center py-24">
        <Spinner label="Checking your access…" />
      </div>
    )
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <div className="text-5xl">🔒</div>
        <h1 className="mt-4 text-lg font-semibold">Not your door</h1>
        <p className="mt-2 text-sm text-muted">
          Only a super admin can create communities, and{' '}
          <span className="font-medium text-ink">{email}</span> isn&apos;t on that list. If that&apos;s
          the wrong account, sign out and use the one in <code>SUPER_ADMIN_EMAILS</code>.
        </p>
      </div>
    )
  }

  // A super admin manages every community, not just the ones they happen to
  // lead — handing leadership over must not cost them oversight.
  const led = isAdmin ? communities : communities.filter((c) => c.role === 'leader')

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6">
      <h1 className="text-xl font-semibold tracking-tight">Admin</h1>
      <CreateCommunity userId={userId} onCreated={reloadCommunities} />
      {led.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-medium">
            {isAdmin ? 'All communities' : 'Communities you lead'}
          </h2>
          {led.map((community) => (
            <ManageCommunity
              key={community.id}
              community={community}
              meId={userId}
              isAdmin={isAdmin}
            />
          ))}
        </section>
      ) : null}
      <FeatureRequests />
    </div>
  )
}

function FeatureRequests() {
  const [rows, setRows] = useState<FeedbackRow[]>([])
  const [names, setNames] = useState<Record<string, string>>({})

  useEffect(() => {
    void (async () => {
      const { data } = await supabase
        .from('feedback')
        .select('id, body, created_at, author_id')
        .order('created_at', { ascending: false })
        .limit(100)
        .then((r) => r, () => ({ data: null }))
      const list = (data as FeedbackRow[]) ?? []
      setRows(list)
      const ids = [...new Set(list.map((r) => r.author_id).filter(Boolean))] as string[]
      if (ids.length) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, display_name')
          .in('id', ids)
        const map: Record<string, string> = {}
        for (const p of profiles ?? []) map[p.id as string] = p.display_name as string
        setNames(map)
      }
    })()
  }, [])

  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium">
        💡 Feature requests from members{rows.length ? ` (${rows.length})` : ''}
      </h2>
      {rows.length === 0 ? (
        <p className="rounded-card border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
          Nothing yet. Members send these from the box at the bottom of their Plans page.
        </p>
      ) : null}
      {rows.map((r) => (
        <div key={r.id} className="rounded-card border border-line bg-surface p-3 text-sm">
          <p className="whitespace-pre-wrap">{r.body}</p>
          <p className="mt-1 text-xs text-muted">
            {r.author_id ? names[r.author_id] ?? 'A member' : 'A member'} ·{' '}
            {new Date(r.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
          </p>
        </div>
      ))}
    </section>
  )
}

function CreateCommunity({
  userId,
  onCreated,
}: {
  userId: string
  onCreated: () => Promise<void>
}) {
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [lat, setLat] = useState<number | null>(12.9716)
  const [lng, setLng] = useState<number | null>(77.5946)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  async function create() {
    const finalSlug = (slug.trim() || slugify(name)).trim()
    if (!name.trim() || !finalSlug) {
      setError('Name it first.')
      return
    }
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.from('communities').insert({
      name: name.trim(),
      slug: finalSlug,
      center_lat: lat ?? 12.9716,
      center_lng: lng ?? 77.5946,
      // No default_zoom: the column's own default is city-level, and the map
      // auto-frames to whatever pins exist anyway (see frame() in MapCanvas),
      // so a hand-picked number only ever applied to a community with nobody
      // in it yet — one screenful, for a few seconds, once.
      created_by: userId,
    })
    setBusy(false)
    if (err) {
      setError(err.message)
      return
    }
    await onCreated()
    setDone(`${name.trim()} created — you're its leader.`)
    setName('')
    setSlug('')
  }

  return (
    <section className="space-y-3 rounded-card border border-line bg-surface p-4">
      <div>
        <h2 className="text-sm font-medium">New community</h2>
        <p className="text-xs text-muted">
          Keep them city-sized. You become the leader and can invite from the map.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setSlug(slugify(e.target.value))
          }}
          placeholder="Bengaluru"
          className="flex-1 rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
        />
        {/* Derived from the name rather than typed — one less box to fill in.
            Still shown, because it is the URL people will end up seeing. */}
        {slug ? (
          <span className="self-center rounded-full bg-paper px-3 py-2 font-mono text-xs text-muted">
            /c/{slug}
          </span>
        ) : null}
      </div>
      <p className="text-xs text-muted">
        Drop the pin where the map should open. It zooms itself to fit everyone once people
        join, so there is nothing else to set.
      </p>
      <PinPicker
        lat={lat}
        lng={lng}
        fallbackCenter={[12.9716, 77.5946]}
        onChange={(a, b) => {
          setLat(a)
          setLng(b)
        }}
      />
      {error ? <p className="text-xs text-down">{error}</p> : null}
      {done ? <p className="text-xs text-up">{done}</p> : null}
      <button
        onClick={create}
        disabled={busy}
        className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {busy ? 'Creating…' : 'Create community'}
      </button>
    </section>
  )
}

function ManageCommunity({
  community,
  meId,
  isAdmin = false,
}: {
  community: MyCommunity
  meId: string
  isAdmin?: boolean
}) {
  const [members, setMembers] = useState<CommunityMember[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const { data } = await supabase
      .from('community_members')
      .select('*')
      .eq('community_id', community.id)
    const rows = (data as CommunityMember[]) ?? []
    rows.sort((a, b) =>
      a.role === b.role ? a.display_name.localeCompare(b.display_name) : a.role === 'leader' ? -1 : 1
    )
    setMembers(rows)
    setLoading(false)
  }, [community.id])

  // Load on mount, not on expand: the collapsed row reports who leads this
  // community, so waiting for a click made it claim "no leader" every time
  // until you opened it.
  useEffect(() => {
    void load()
  }, [load])

  async function makeLeader(userId: string) {
    setError(null)
    const { data, error: err } = await supabase.rpc('transfer_leadership', {
      p_community: community.id,
      p_new_leader: userId,
    })
    if (err || !data?.ok) setError(err?.message ?? `Couldn't transfer (${data?.reason}).`)
    await load()
  }

  async function remove(userId: string) {
    await supabase
      .from('memberships')
      .delete()
      .eq('community_id', community.id)
      .eq('user_id', userId)
    await load()
  }

  async function stepDown(userId: string) {
    setError(null)
    const { error: err } = await supabase
      .from('memberships')
      .update({ role: 'member' })
      .eq('community_id', community.id)
      .eq('user_id', userId)
    if (err) setError(err.message)
    await load()
  }

  const leader = members.find((m) => m.role === 'leader')

  return (
    <div className="rounded-card border border-line bg-surface p-4">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between">
        <span className="font-medium">{community.name}</span>
        <span className="text-xs text-muted">
          {loading && members.length === 0
            ? '…'
            : leader
              ? `led by ${leader.display_name}`
              : 'no leader yet'}{' '}
          {open ? '· hide' : '· manage'}
        </span>
      </button>

      {open ? (
        <div className="mt-3 space-y-1">
          {loading ? <Spinner /> : null}
          {members.map((member) => (
            <div key={member.user_id} className="flex items-center gap-3 py-1.5">
              <Avatar profile={member} size={28} />
              <span className="min-w-0 flex-1 truncate text-sm">
                {member.display_name}
                {member.user_id === meId ? <span className="text-muted"> (you)</span> : null}
              </span>
              {member.is_super ? (
                <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-white">
                  super lead
                </span>
              ) : null}
              {member.role === 'leader' ? (
                <>
                  <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
                    leader
                  </span>
                  {/* Only a super admin may leave a community with no leader. */}
                  {isAdmin ? (
                    <button
                      onClick={() => void stepDown(member.user_id)}
                      className="rounded-full px-2 py-1 text-xs text-muted hover:text-down"
                    >
                      Step down
                    </button>
                  ) : null}
                </>
              ) : (
                <>
                  <button
                    onClick={() => void makeLeader(member.user_id)}
                    className="rounded-full border border-line px-2 py-1 text-xs hover:bg-paper"
                  >
                    Make leader
                  </button>
                  <button
                    onClick={() => void remove(member.user_id)}
                    className="rounded-full px-2 py-1 text-xs text-muted hover:text-down"
                  >
                    Remove
                  </button>
                </>
              )}
            </div>
          ))}
          {!loading && members.length === 0 ? (
            <p className="text-sm text-muted">Nobody has completed a profile here yet.</p>
          ) : null}
          {error ? <p className="text-xs text-down">{error}</p> : null}
          <p className="pt-1 text-xs text-muted">
            One leader per community — &ldquo;Make leader&rdquo; automatically steps the current one down.
          </p>
        </div>
      ) : null}
    </div>
  )
}
