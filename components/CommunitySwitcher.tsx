'use client'
import type { MyCommunity } from '@/lib/types'

/** Labelled so nobody wonders what the dropdown is. */
export default function CommunitySwitcher({
  communities,
  value,
  onChange,
}: {
  communities: MyCommunity[]
  value: string
  onChange: (slug: string) => void
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">Community</span>
      {communities.length <= 1 ? (
        <span className="text-sm font-medium">{communities[0]?.name ?? '—'}</span>
      ) : (
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="rounded-full border border-line bg-surface px-2 py-1 text-sm font-medium outline-none focus:border-accent"
        >
          {communities.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      )}
    </span>
  )
}
