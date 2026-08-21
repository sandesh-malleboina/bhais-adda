'use client'
import type { MyCommunity } from '@/lib/types'

export default function CommunitySwitcher({
  communities,
  value,
  onChange,
}: {
  communities: MyCommunity[]
  value: string
  onChange: (slug: string) => void
}) {
  if (communities.length <= 1) {
    return <span className="text-sm font-medium">{communities[0]?.name ?? 'No community'}</span>
  }
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-medium outline-none focus:border-accent"
    >
      {communities.map((c) => (
        <option key={c.id} value={c.slug}>
          {c.name}
        </option>
      ))}
    </select>
  )
}
