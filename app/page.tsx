'use client'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useState } from 'react'
import AppShell, { useAdda } from '@/components/AppShell'
import Chat from '@/components/Chat'
import CommunitySettings from '@/components/CommunitySettings'
import InviteModal from '@/components/InviteModal'
import MemberCard from '@/components/MemberCard'
import MemberList from '@/components/MemberList'
import Notes from '@/components/Notes'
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
  const { userId, profile, communities, selected, isAdmin, reloadCommunities } = useAdda()
  const myPin =
    profile && hasPin(profile) ? { lat: profile.lat as number, lng: profile.lng as number } : null
  const [members, setMembers] = useState<CommunityMember[]>([])
  const [loading, setLoading] = useState(true)
  const [picked, setPicked] = useState<CommunityMember | null>(null)
  const [focus, setFocus] = useState<{ userId: string; nonce: number } | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)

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
  // Super admins carry leader powers everywhere, including communities they
  // only oversee and never joined.
  const canLead = selected.role === 'leader' || isAdmin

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

        {/* Floating controls: the invite chip lives top-left of the map itself
            (matching the approved design), the roster-sheet opener top-right —
            splitting them keeps both clear of Leaflet's own bottom-right +/-. */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] flex items-start justify-between gap-2 p-3">
          {canLead ? (
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                onClick={() => setInviteOpen(true)}
                className="rounded-full bg-accent px-3 py-1.5 text-sm font-medium text-white shadow-sm"
              >
                + pull someone in
              </button>
              {/* A leader can edit their community but /admin is super-lead
                  only, so this is their way in. */}
              <button
                onClick={() => setSettingsOpen(true)}
                aria-label="Community settings"
                title="Community settings"
                className="grid size-8 place-items-center rounded-full border border-line bg-surface/95 shadow-sm backdrop-blur"
              >
                {/* A pencil, not a cog: the eight-spoke cog reads as a sun at
                    16px, which is exactly how it looked. */}
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M4 20h4L20 8a2.8 2.8 0 0 0-4-4L4 16v4z" />
                  <path d="M14.5 5.5 18.5 9.5" />
                </svg>
              </button>
            </div>
          ) : (
            <span />
          )}
          {/* Right-hand group. Notes are account-level, not community-level, so
              they sit apart from the leader's invite and settings controls — and
              on a phone this side has room for them where the left does not. */}
          <div className="flex items-center gap-2">
            <Notes userId={userId} />
            <button
              onClick={() => setChatOpen(true)}
              aria-label="Group chat"
              title="The group chat"
              className="pointer-events-auto grid size-8 place-items-center rounded-full border border-line bg-surface/95 shadow-sm backdrop-blur transition-colors hover:border-accent hover:text-accent"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M4 5.5h16v11H9l-4 3.5v-3.5H4z" />
              </svg>
            </button>
            <button
              onClick={() => setSheetOpen(true)}
              className="pointer-events-auto rounded-full border border-line bg-surface/95 px-3 py-1.5 text-sm shadow-sm backdrop-blur sm:hidden"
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
              // Nobody removes the sitting leader, super lead included: that
              // would leave the community with nobody in charge. Hand over
              // first, then remove.
              canKick={
                picked.user_id !== userId &&
                picked.role !== 'leader' &&
                (isAdmin || selected.role === 'leader')
              }
              communityCreatedAt={selected.created_at}
              viewerIsAdmin={isAdmin}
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

      {/* Roster: a column on desktop, a sheet on mobile. `sm:flex flex-col`
          rather than `sm:block`: MemberList's root now sizes itself with
          flex-1, which only does anything when its immediate parent is a flex
          container — this aside has a definite height already (stretched by
          the outer row-flex), it just wasn't flex itself. */}
      <aside className="hidden w-80 shrink-0 flex-col border-l border-line bg-surface sm:flex">
        <MemberList members={members} meId={userId} myPin={myPin} onPick={pick} />
      </aside>

      {sheetOpen ? (
        <div
          className="fixed inset-0 z-[800] bg-scrim sm:hidden"
          onClick={() => setSheetOpen(false)}
        >
          <div
            // flex + max-h, not a bare max-h block: without an explicit flex
            // column here, MemberList's `h-full` has no definite height to
            // resolve against (an absolutely-positioned box with `top: auto`
            // takes a shrink-to-fit height, not one from max-height), so its
            // inner `flex-1` list grew to fit every member and this div's own
            // overflow-hidden silently clipped the tail with no way to scroll
            // to it. This is why the roster looked stuck on a phone.
            className="animate-sheet absolute inset-x-0 bottom-0 flex max-h-[70dvh] flex-col overflow-hidden rounded-t-2xl bg-surface"
            onClick={(e) => e.stopPropagation()}
          >
            <MemberList members={members} meId={userId} myPin={myPin} onPick={pick} />
          </div>
        </div>
      ) : null}

      {inviteOpen ? (
        <InviteModal community={selected} meId={userId} onClose={() => setInviteOpen(false)} />
      ) : null}

      {settingsOpen ? (
        <CommunitySettings
          community={selected}
          onSaved={reloadCommunities}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}

      {chatOpen ? (
        <Chat
          communityId={selected.id}
          meId={userId}
          members={members}
          canModerate={canLead}
          onClose={() => setChatOpen(false)}
        />
      ) : null}
    </div>
  )
}
