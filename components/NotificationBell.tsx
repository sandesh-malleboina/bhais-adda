'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { createPortal } from 'react-dom'
import { supabase } from '@/lib/supabase/browser'
import { useRefetchOnFocus } from '@/lib/hooks'
import type { MyCommunity } from '@/lib/types'

type Item = {
  kind: 'message' | 'plan'
  id: string
  communityId: string
  communityName: string
  slug: string
  title: string
  by: string | null
  createdAt: string
}

const PANEL_WIDTH = 320
const MARGIN = 12

/**
 * What's new since you last looked — new chat messages and new plans, across
 * every community you're in. Entirely in-app: no push, no permission prompt,
 * no service worker. The count is two cheap `count: exact, head: true`
 * queries so it costs almost nothing on every page load; the actual list is
 * only fetched once the dropdown opens.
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

  const refreshCount = useCallback(async () => {
    if (communityIds.length === 0) {
      setCount(0)
      return
    }
    const [msgs, plans] = await Promise.all([
      supabase
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .in('community_id', communityIds)
        .gt('created_at', seenAt),
      supabase
        .from('events')
        .select('id', { count: 'exact', head: true })
        .in('community_id', communityIds)
        .gt('created_at', seenAt),
    ])
    setCount((msgs.count ?? 0) + (plans.count ?? 0))
    // No table yet (migration 008 not run) reads as "nothing new" rather than
    // an error banner — there is genuinely nothing to show either way.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [communityIds.join(','), seenAt])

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

    const [msgs, plans] = await Promise.all([
      supabase
        .from('messages_with_author')
        .select('id, community_id, body, author_name, created_at')
        .in('community_id', communityIds)
        .gt('created_at', seenAt)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('events_with_author')
        .select('id, community_id, title, author_name, created_at')
        .in('community_id', communityIds)
        .gt('created_at', seenAt)
        .order('created_at', { ascending: false })
        .limit(20),
    ])

    const rows: Item[] = [
      ...((msgs.data ?? []) as { id: string; community_id: string; body: string; author_name: string | null; created_at: string }[]).map(
        (m) => ({
          kind: 'message' as const,
          id: m.id,
          communityId: m.community_id,
          communityName: bySlug.get(m.community_id)?.name ?? 'a community',
          slug: bySlug.get(m.community_id)?.slug ?? '',
          title: m.body,
          by: m.author_name,
          createdAt: m.created_at,
        })
      ),
      ...((plans.data ?? []) as { id: string; community_id: string; title: string; author_name: string | null; created_at: string }[]).map(
        (e) => ({
          kind: 'plan' as const,
          id: e.id,
          communityId: e.community_id,
          communityName: bySlug.get(e.community_id)?.name ?? 'a community',
          slug: bySlug.get(e.community_id)?.slug ?? '',
          title: e.title,
          by: e.author_name,
          createdAt: e.created_at,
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
                          href={item.kind === 'message' ? `/?c=${item.slug}` : `/c/${item.slug}`}
                          onClick={() => setOpen(false)}
                          className="block px-3 py-2 hover:bg-paper"
                        >
                          <p className="text-xs text-muted">
                            {item.kind === 'message' ? '💬 ' : '📋 '}
                            {item.communityName} · {item.by ?? 'someone'}
                          </p>
                          <p className="truncate text-sm">{item.title}</p>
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
