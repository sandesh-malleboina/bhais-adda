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

  const led = communities.filter((c) => c.role === 'leader')

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6">
      <h1 className="text-xl font-semibold tracking-tight">Admin</h1>
      <CreateCommunity userId={userId} onCreated={reloadCommunities} />
      {led.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-medium">Communities you lead</h2>
          {led.map((community) => (
            <ManageCommunity key={community.id} community={community} meId={userId} />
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

  if (rows.length === 0) return null
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium">💡 Feature requests from members</h2>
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
  const [zoom, setZoom] = useState(11)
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
      default_zoom: zoom,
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
        <input
          value={slug}
          onChange={(e) => setSlug(slugify(e.target.value))}
          placeholder="bengaluru"
          className="w-40 rounded-lg border border-line bg-paper px-3 py-2 font-mono text-xs outline-none focus:border-accent"
        />
      </div>
      <p className="text-xs text-muted">Drop the pin where the map should open.</p>
      <PinPicker
        lat={lat}
        lng={lng}
        fallbackCenter={[12.9716, 77.5946]}
        onChange={(a, b) => {
          setLat(a)
          setLng(b)
        }}
      />
      <label className="flex items-center gap-3 text-sm">
        <span className="text-muted">Opening zoom</span>
        <input
          type="range"
          min={8}
          max={15}
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          className="flex-1"
        />
        <span className="w-6 text-right font-mono text-xs">{zoom}</span>
      </label>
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

function ManageCommunity({ community, meId }: { community: MyCommunity; meId: string }) {
  const [members, setMembers] = useState<CommunityMember[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const { data } = await supabase
      .from('community_members')
      .select('*')
      .eq('community_id', community.id)
    setMembers((data as CommunityMember[]) ?? [])
    setLoading(false)
  }, [community.id])

  useEffect(() => {
    if (open) void load()
  }, [open, load])

  async function setRole(userId: string, role: 'leader' | 'member') {
    await supabase
      .from('memberships')
      .update({ role })
      .eq('community_id', community.id)
      .eq('user_id', userId)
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

  return (
    <div className="rounded-card border border-line bg-surface p-4">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between">
        <span className="font-medium">{community.name}</span>
        <span className="text-xs text-muted">{open ? 'Hide' : 'Manage people'}</span>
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
              <span className="text-xs text-muted">{member.role}</span>
              {member.user_id === meId ? null : (
                <>
                  <button
                    onClick={() => void setRole(member.user_id, member.role === 'leader' ? 'member' : 'leader')}
                    className="rounded-full border border-line px-2 py-1 text-xs hover:bg-paper"
                  >
                    {member.role === 'leader' ? 'Demote' : 'Make leader'}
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
        </div>
      ) : null}
    </div>
  )
}
