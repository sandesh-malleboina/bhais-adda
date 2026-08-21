'use client'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useState } from 'react'
import AppShell, { useAdda } from '@/components/AppShell'
import CommunitySwitcher from '@/components/CommunitySwitcher'
import InviteModal from '@/components/InviteModal'
import MemberCard from '@/components/MemberCard'
import MemberList from '@/components/MemberList'
import { Spinner } from '@/components/Spinner'
import { RowSkeletons } from '@/components/Skeleton'
import { supabase } from '@/lib/supabase/browser'
import { useRefetchOnFocus } from '@/lib/hooks'
import type { CommunityMember } from '@/lib/types'
import { hasPin } from '@/lib/geo'

// Leaflet reaches for `window` as soon as it loads, so the canvas is client-only.
const MapCanvas = dynamic(() => import('@/components/MapCanvas'), {
  ssr: false,
  loading: () => (
    <div className="grid size-full place-items-center bg-[#e8e3dc]">
      <Spinner label="Loading map…" />
    </div>
  ),
})

export default function MapPage() {
  return (
    <AppShell>
      <MapView />
    </AppShell>
  )
}

function MapView() {
  const { userId, profile, communities, selected, selectSlug } = useAdda()
  const myPin =
    profile && hasPin(profile) ? { lat: profile.lat as number, lng: profile.lng as number } : null
  const [members, setMembers] = useState<CommunityMember[]>([])
  const [loading, setLoading] = useState(true)
  const [picked, setPicked] = useState<CommunityMember | null>(null)
  const [focus, setFocus] = useState<{ userId: string; nonce: number } | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [inviteOpen, setInviteOpen] = useState(false)

  const load = useCallback(async () => {
    if (!selected) return
    setLoading(true)
    const { data } = await supabase
      .from('community_members')
      .select('*')
      .eq('community_id', selected.id)
    setMembers((data as CommunityMember[]) ?? [])
    setLoading(false)
  }, [selected])

  useEffect(() => {
    setPicked(null)
    setFocus(null)
    void load()
  }, [load])

  useRefetchOnFocus(load)

  // Deep link: /?m=<user_id> opens that member's card and flies to their pin.
  useEffect(() => {
    if (members.length === 0) return
    const wanted = new URLSearchParams(window.location.search).get('m')
    if (!wanted) return
    const member = members.find((x) => x.user_id === wanted)
    if (member) {
      setPicked(member)
      if (hasPin(member)) setFocus((prev) => ({ userId: member.user_id, nonce: (prev?.nonce ?? 0) + 1 }))
      // One-shot: clear the param so closing the card doesn't re-trigger.
      const url = new URL(window.location.href)
      url.searchParams.delete('m')
      window.history.replaceState(null, '', url.toString())
    }
  }, [members])

  function pick(member: CommunityMember) {
    setPicked(member)
    setSheetOpen(false)
    if (hasPin(member)) setFocus((prev) => ({ userId: member.user_id, nonce: (prev?.nonce ?? 0) + 1 }))
  }

  if (!selected) return null

  const withPins = members.filter(hasPin).length

  return (
    <div className="relative flex h-[calc(100dvh-7rem)] flex-col sm:h-[calc(100dvh-3.5rem)] sm:flex-row">
      {/* Map */}
      <div className="relative flex-1">
        <MapCanvas
          members={members}
          center={[selected.center_lat, selected.center_lng]}
          zoom={selected.default_zoom}
          meId={userId}
          fitKey={selected.id}
          focus={focus}
          onSelect={setPicked}
        />

        {/* Floating controls */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] flex items-start gap-2 p-3">
          <div className="pointer-events-auto rounded-full border border-line bg-surface/95 px-1 py-1 shadow-sm backdrop-blur">
            <CommunitySwitcher
              communities={communities}
              value={selected.slug}
              onChange={selectSlug}
            />
          </div>
          <div className="pointer-events-auto ml-auto flex gap-2">
            {selected.role === 'leader' ? (
              <button
                onClick={() => setInviteOpen(true)}
                className="rounded-full bg-accent px-3 py-1.5 text-sm font-medium text-white shadow-sm"
              >
                Invite
              </button>
            ) : null}
            <button
              onClick={() => setSheetOpen(true)}
              className="rounded-full border border-line bg-surface/95 px-3 py-1.5 text-sm shadow-sm backdrop-blur sm:hidden"
            >
              {members.length} people
            </button>
          </div>
        </div>

        {/* The clicked-member card */}
        {picked ? (
          <div className="absolute inset-x-3 bottom-3 z-[500] sm:right-auto sm:w-80">
            <MemberCard
              member={picked}
              isMe={picked.user_id === userId}
              myPin={myPin}
              shareSlug={selected.slug}
              canKick={selected.role === 'leader' && picked.role !== 'leader'}
              onKick={() => {
                void supabase
                  .from('memberships')
                  .delete()
                  .eq('community_id', selected.id)
                  .eq('user_id', picked.user_id)
                  .then(() => {
                    setPicked(null)
                    void load()
                  })
              }}
              onClose={() => setPicked(null)}
            />
          </div>
        ) : null}

        {loading ? (
          <div className="absolute bottom-3 left-3 z-[500] rounded-full bg-surface/95 px-3 py-1.5 shadow-sm">
            <Spinner label="Loading people…" />
          </div>
        ) : null}

        {!loading && withPins === 0 ? (
          <div className="absolute inset-x-3 bottom-3 z-[500] rounded-card border border-line bg-surface p-4 text-sm sm:w-80">
            <p className="font-medium">Nobody has dropped a pin yet</p>
            <p className="mt-1 text-muted">
              Go to <span className="font-medium">You</span> and drop yours — the map fills up from
              there.
            </p>
          </div>
        ) : null}
      </div>

      {/* Roster: a column on desktop, a sheet on mobile */}
      <aside className="hidden w-80 shrink-0 border-l border-line bg-surface sm:block">
        <MemberList members={members} meId={userId} myPin={myPin} onPick={pick} />
      </aside>

      {sheetOpen ? (
        <div
          className="fixed inset-0 z-[800] bg-ink/40 sm:hidden"
          onClick={() => setSheetOpen(false)}
        >
          <div
            className="animate-sheet absolute inset-x-0 bottom-0 max-h-[70dvh] overflow-hidden rounded-t-2xl bg-surface"
            onClick={(e) => e.stopPropagation()}
          >
            <MemberList members={members} meId={userId} myPin={myPin} onPick={pick} />
          </div>
        </div>
      ) : null}

      {inviteOpen ? (
        <InviteModal community={selected} meId={userId} onClose={() => setInviteOpen(false)} />
      ) : null}
    </div>
  )
}
