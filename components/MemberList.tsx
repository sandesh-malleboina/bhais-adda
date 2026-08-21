'use client'
import { useMemo, useState } from 'react'
import type { CommunityMember } from '@/lib/types'
import { hasPin } from '@/lib/geo'
import { Avatar } from './AppShell'

export default function MemberList({
  members,
  meId,
  onPick,
}: {
  members: CommunityMember[]
  meId: string
  onPick: (member: CommunityMember) => void
}) {
  const [query, setQuery] = useState('')

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    const sorted = [...members].sort((a, b) => {
      if (a.user_id === meId) return -1
      if (b.user_id === meId) return 1
      return a.display_name.localeCompare(b.display_name)
    })
    if (!q) return sorted
    return sorted.filter(
      (m) =>
        m.display_name.toLowerCase().includes(q) ||
        (m.area_label ?? '').toLowerCase().includes(q)
    )
  }, [members, meId, query])

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line p-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${members.length} ${members.length === 1 ? 'person' : 'people'}…`}
          className="w-full rounded-full border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
        />
      </div>
      <ul className="flex-1 divide-y divide-line overflow-y-auto">
        {shown.map((member) => (
          <li key={member.user_id}>
            <button
              onClick={() => onPick(member)}
              className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-paper"
            >
              <div className="relative shrink-0">
                <Avatar profile={member} size={36} />
                {member.emoji ? (
                  <span className="absolute -bottom-1 -right-1 text-xs">{member.emoji}</span>
                ) : null}
              </div>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-medium">{member.display_name}</span>
                  {member.user_id === meId ? (
                    <span className="text-[10px] text-accent">you</span>
                  ) : null}
                </span>
                <span className="block truncate text-xs text-muted">
                  {member.status || member.area_label || (hasPin(member) ? 'On the map' : 'No pin yet')}
                </span>
              </span>
              {!hasPin(member) ? <span className="text-[10px] text-muted">no pin</span> : null}
            </button>
          </li>
        ))}
        {shown.length === 0 ? (
          <li className="px-3 py-6 text-center text-sm text-muted">Nobody matches that.</li>
        ) : null}
      </ul>
    </div>
  )
}
