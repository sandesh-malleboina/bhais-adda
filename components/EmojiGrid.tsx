'use client'
import { BADGE_EMOJIS } from '@/lib/events'

export default function EmojiGrid({
  value,
  onChange,
}: {
  value: string | null
  onChange: (emoji: string | null) => void
}) {
  return (
    <div className="rounded-card border border-line bg-surface p-2">
      <div className="grid grid-cols-8 gap-1 sm:grid-cols-12">
        <button
          type="button"
          onClick={() => onChange(null)}
          className={`grid aspect-square place-items-center rounded-lg text-xs ${
            value ? 'text-muted hover:bg-paper' : 'bg-accent-soft text-accent'
          }`}
          title="No emoji"
        >
          ✕
        </button>
        {BADGE_EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onChange(emoji)}
            className={`grid aspect-square place-items-center rounded-lg text-lg ${
              value === emoji ? 'bg-accent-soft ring-1 ring-accent' : 'hover:bg-paper'
            }`}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  )
}
