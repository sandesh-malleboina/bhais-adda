'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { createPortal } from 'react-dom'
import { supabase } from '@/lib/supabase/browser'
import { useRefetchOnFocus } from '@/lib/hooks'
import type { MyCommunity } from '@/lib/types'

type Kind = 'plan' | 'rsvp' | 'member' | 'leader' | 'profile' | 'settings'

type Item = {
  kind: Kind
  id: string
  slug: string
  communityName: string
  icon: string
  headline: string
  detail: string
  createdAt: string
}

const ICON: Record<Kind, string> = {
  plan: '📋',
  rsvp: '🙋',
  member: '👋',
  leader: '👑',
  profile: '✏️',
  settings: '⚙️',
}

const PANEL_WIDTH = 320
const MARGIN = 12

/**
 * What's new since you last looked, across every community you're in:
 * new plans, new "I'm pulling up"s, new members, leadership changes, someone
 * updating their profile, and community settings edits. Deliberately not
 * chat — a live thread you can already see is filling up is not something
 * that needs a second nudge on top.
 *
 * Entirely in-app: no push, no permission prompt, no service worker. The
 * badge count is six cheap `count: exact, head: true` queries, one per
 * source, so it costs almost nothing on every page load; the actual list —
 * six more queries, this time for real rows — is only fetched once the
 * dropdown opens.
 */
export default function NotificationBell({
  userId,
  communities,
  seenAt,
  onSeen,
}: {
  userId: string
  communities: MyCommunity[]
  seenAt: string
  onSeen: () => void
}) {
  const [count, setCount] = useState(0)
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Item[] | null>(null)
  // Fixed-position coordinates for the portalled panel, computed from the
  // button's real on-screen position — see the button's onClick.
  const [pos, setPos] = useState({ top: 0, left: 0, width: PANEL_WIDTH })
  const buttonRef = useRef<HTMLButtonElement>(null)

  const communityIds = communities.map((c) => c.id)
  const bySlug = new Map(communities.map((c) => [c.id, c]))
  const nameOf = (id: string) => bySlug.get(id)?.name ?? 'a community'
  const slugOf = (id: string) => bySlug.get(id)?.slug ?? ''

  const refreshCount = useCallback(async () => {
    if (communityIds.length === 0) {
      setCount(0)
      return
    }
    const head = { count: 'exact' as const, head: true }
    const [plans, rsvps, members, leaders, profiles, settings] = await Promise.all([
      supabase.from('events').select('id', head).in('community_id', communityIds).gt('created_at', seenAt),
      supabase
        .from('event_rsvps_with_context')
        .select('event_id', head)
        .in('community_id', communityIds)
        .gt('created_at', seenAt)
        .neq('user_id', userId),
      supabase
        .from('community_members')
        .select('user_id', head)
        .in('community_id', communityIds)
        .gt('joined_at', seenAt)
        .neq('user_id', userId),
      supabase
        .from('community_members')
        .select('user_id', head)
        .in('community_id', communityIds)
        .eq('role', 'leader')
        .gt('role_changed_at', seenAt),
      supabase
        .from('community_members')
        .select('user_id', head)
        .in('community_id', communityIds)
        .gt('profile_updated_at', seenAt)
        .neq('user_id', userId),
      supabase.from('communities').select('id', head).in('id', communityIds).gt('updated_at', seenAt),
    ])
    setCount(
      (plans.count ?? 0) +
        (rsvps.count ?? 0) +
        (members.count ?? 0) +
        (leaders.count ?? 0) +
        (profiles.count ?? 0) +
        (settings.count ?? 0)
    )
    // A source whose migration hasn't run yet errors and reads as "nothing
    // new" from it rather than an error banner — there is genuinely nothing
    // to show either way.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [communityIds.join(','), seenAt, userId])

  useEffect(() => {
    void refreshCount()
  }, [refreshCount])
  useRefetchOnFocus(refreshCount)

  async function toggle() {
    const next = !open
    if (next && buttonRef.current) {
      // Computed fresh at open time, not tracked continuously: the dropdown
      // is short-lived and closes on any outside tap, so there's nothing to
      // reposition for. Clamped so a bell near the right edge on a phone
      // never pushes the panel off either side of a narrow viewport — the
      // bug that prompted this: right-0 with a flat 320px width ran the
      // panel's left edge straight off-screen on mobile portrait.
      const rect = buttonRef.current.getBoundingClientRect()
      const width = Math.min(PANEL_WIDTH, window.innerWidth - MARGIN * 2)
      const left = Math.min(Math.max(MARGIN, rect.right - width), window.innerWidth - width - MARGIN)
      setPos({ top: rect.bottom + 8, left, width })
    }
    setOpen(next)
    if (!next || communityIds.length === 0) return

    const [plans, rsvps, members, leaders, profiles, settings] = await Promise.all([
      supabase
        .from('events_with_author')
        .select('id, community_id, title, author_name, created_at')
        .in('community_id', communityIds)
        .gt('created_at', seenAt)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('event_rsvps_with_context')
        .select('event_id, community_id, event_title, display_name, created_at')
        .in('community_id', communityIds)
        .gt('created_at', seenAt)
        .neq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('community_members')
        .select('user_id, community_id, display_name, joined_at')
        .in('community_id', communityIds)
        .gt('joined_at', seenAt)
        .neq('user_id', userId)
        .order('joined_at', { ascending: false })
        .limit(20),
      supabase
        .from('community_members')
        .select('user_id, community_id, display_name, role_changed_at')
        .in('community_id', communityIds)
        .eq('role', 'leader')
        .gt('role_changed_at', seenAt)
        .order('role_changed_at', { ascending: false })
        .limit(20),
      supabase
        .from('community_members')
        .select('user_id, community_id, display_name, profile_updated_at')
        .in('community_id', communityIds)
        .gt('profile_updated_at', seenAt)
        .neq('user_id', userId)
        .order('profile_updated_at', { ascending: false })
        .limit(20),
      supabase
        .from('communities')
        .select('id, name, updated_at')
        .in('id', communityIds)
        .gt('updated_at', seenAt)
        .order('updated_at', { ascending: false })
        .limit(20),
    ])

    const rows: Item[] = [
      ...((plans.data ?? []) as { id: string; community_id: string; title: string; author_name: string | null; created_at: string }[]).map(
        (e): Item => ({
          kind: 'plan',
          id: e.id,
          slug: slugOf(e.community_id),
          communityName: nameOf(e.community_id),
          icon: ICON.plan,
          headline: e.title,
          detail: e.author_name ? `posted by ${e.author_name}` : 'a new plan',
          createdAt: e.created_at,
        })
      ),
      ...(
        (rsvps.data ?? []) as {
          event_id: string
          community_id: string
          event_title: string
          display_name: string | null
          created_at: string
        }[]
      ).map(
        (r): Item => ({
          kind: 'rsvp',
          id: `${r.event_id}-${r.created_at}`,
          slug: slugOf(r.community_id),
          communityName: nameOf(r.community_id),
          icon: ICON.rsvp,
          headline: `${r.display_name ?? 'someone'} is pulling up`,
          detail: r.event_title,
          createdAt: r.created_at,
        })
      ),
      ...(
        (members.data ?? []) as { user_id: string; community_id: string; display_name: string; joined_at: string }[]
      ).map(
        (m): Item => ({
          kind: 'member',
          id: `${m.community_id}-${m.user_id}`,
          slug: slugOf(m.community_id),
          communityName: nameOf(m.community_id),
          icon: ICON.member,
          headline: m.display_name,
          detail: 'joined the crew',
          createdAt: m.joined_at,
        })
      ),
      ...(
        (leaders.data ?? []) as {
          user_id: string
          community_id: string
          display_name: string
          role_changed_at: string
        }[]
      ).map(
        (l): Item => ({
          kind: 'leader',
          id: `${l.community_id}-${l.user_id}`,
          slug: slugOf(l.community_id),
          communityName: nameOf(l.community_id),
          icon: ICON.leader,
          headline: `${l.display_name} is now the leader`,
          detail: 'leadership changed',
          createdAt: l.role_changed_at,
        })
      ),
      ...(
        (profiles.data ?? []) as {
          user_id: string
          community_id: string
          display_name: string
          profile_updated_at: string
        }[]
      ).map(
        (p): Item => ({
          kind: 'profile',
          id: `${p.community_id}-${p.user_id}-${p.profile_updated_at}`,
          slug: slugOf(p.community_id),
          communityName: nameOf(p.community_id),
          icon: ICON.profile,
          headline: p.display_name,
          detail: 'updated their profile',
          createdAt: p.profile_updated_at,
        })
      ),
      ...((settings.data ?? []) as { id: string; name: string; updated_at: string }[]).map(
        (c): Item => ({
          kind: 'settings',
          id: c.id,
          slug: slugOf(c.id),
          communityName: c.name,
          icon: ICON.settings,
          headline: 'community settings changed',
          detail: c.name,
          createdAt: c.updated_at,
        })
      ),
    ].sort((a, b) => b.createdAt.localeCompare(a.createdAt))

    setItems(rows)

    // Seen the moment the dropdown opens, same moment the badge clears —
    // reading further down the list doesn't get to re-trigger the count.
    setCount(0)
    await supabase.from('profiles').update({ notifications_seen_at: new Date().toISOString() }).eq('id', userId)
    onSeen()
  }

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        onClick={() => void toggle()}
        aria-label={count > 0 ? `Notifications — ${count} new` : 'Notifications'}
        className="relative grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-paper hover:text-ink"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 10a6 6 0 1 1 12 0c0 4 1.5 5.5 2 6H4c.5-.5 2-2 2-6Z" />
          <path d="M10 20a2 2 0 0 0 4 0" />
        </svg>
        {count > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-[18px] place-items-center rounded-full border-2 border-surface bg-accent px-1 text-[10px] font-semibold leading-[14px] text-white">
            {count > 9 ? '9+' : count}
          </span>
        ) : null}
      </button>

      {open
        ? createPortal(
            <>
              {/* Portalled to <body>: the header this button lives in sets
                  backdrop-blur, which makes it the containing block for any
                  position:fixed descendant — a plain `fixed inset-0` nested
                  inside it only ever covered the 56px header bar, not the
                  page, which is why tapping the map or anywhere below the
                  header never reached this and closed the panel. */}
              <div className="fixed inset-0 z-[690]" onClick={() => setOpen(false)} />
              <div
                className="animate-sheet fixed z-[700] max-h-[70dvh] overflow-y-auto rounded-card border border-line bg-surface shadow-lg"
                style={{ top: pos.top, left: pos.left, width: pos.width }}
              >
                <p className="px-3 pb-1 pt-3 text-xs font-medium text-muted">what&apos;s new</p>
                {items === null ? (
                  <p className="p-4 text-sm text-muted">loading…</p>
                ) : items.length === 0 ? (
                  <p className="p-4 text-sm text-muted">nothing new since last time</p>
                ) : (
                  <ul className="divide-y divide-line pb-1">
                    {items.map((item) => (
                      <li key={`${item.kind}-${item.id}`}>
                        <Link
                          href={item.kind === 'plan' || item.kind === 'rsvp' ? `/c/${item.slug}` : `/?c=${item.slug}`}
                          onClick={() => setOpen(false)}
                          className="block px-3 py-2 hover:bg-paper"
                        >
                          <p className="text-xs text-muted">
                            {item.icon} {item.communityName}
                          </p>
                          <p className="truncate text-sm">{item.headline}</p>
                          <p className="truncate text-xs text-muted">{item.detail}</p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>,
            document.body
          )
        : null}
    </div>
  )
}
