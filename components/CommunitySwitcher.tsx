'use client'
import type { MyCommunity } from '@/lib/types'

/**
 * Lives in the header, so it has to stay narrow. The 👥 glyph carries the
 * meaning on phones; the word "Community" appears once there's room, and is
 * always present for screen readers.
 */
export default function CommunitySwitcher({
  communities,
  value,
  onChange,
}: {
  communities: MyCommunity[]
  value: string
  onChange: (slug: string) => void
}) {
  if (communities.length === 0) return null

  const current = communities.find((c) => c.slug === value) ?? communities[0]

  if (communities.length === 1) {
    return (
      <span className="flex min-w-0 items-center gap-1.5 rounded-full bg-paper px-3 py-1.5">
        <span aria-hidden className="text-[13px] leading-none">👥</span>
        <span className="hidden text-[10px] font-semibold uppercase tracking-wide text-muted md:inline">
          Community
        </span>
        <span className="truncate text-sm font-medium">{current.name}</span>
      </span>
    )
  }

  return (
    <label className="flex min-w-0 items-center gap-1.5 rounded-full bg-paper px-2.5 py-1 transition-colors hover:bg-accent-soft">
      <span aria-hidden className="text-[13px] leading-none">👥</span>
      <span className="hidden text-[10px] font-semibold uppercase tracking-wide text-muted md:inline">
        Community
      </span>
      <select
        aria-label="Community"
        value={current.slug}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 max-w-[9rem] cursor-pointer truncate bg-transparent py-0.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        {communities.map((c) => (
          <option key={c.id} value={c.slug}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  )
}
