'use client'
import { useState } from 'react'
import { kindOf } from '@/lib/events'
import { prettyDate, prettyTime } from '@/lib/geo'
import type { EventRow } from '@/lib/types'
import { Avatar } from './AppShell'

export default function EventCard({
  event,
  myVote,
  canDelete,
  past,
  onVote,
  onDelete,
}: {
  event: EventRow
  myVote: -1 | 1 | 0
  canDelete: boolean
  past: boolean
  onVote: (value: 1 | -1) => void
  onDelete: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const meta = kindOf(event.kind)
  const time = prettyTime(event.starts_at)
  const score = event.ups - event.downs

  return (
    <article
      className={`rounded-card border border-line bg-surface p-4 ${past ? 'opacity-75' : ''}`}
    >
      <div className="flex gap-3">
        <div className="flex w-10 shrink-0 flex-col items-center gap-1">
          <button
            onClick={() => onVote(1)}
            aria-label="Up"
            className={`rounded-md px-1.5 leading-none ${
              myVote === 1 ? 'text-up' : 'text-muted hover:text-ink'
            }`}
          >
            ▲
          </button>
          <span
            className={`text-sm font-semibold ${
              score > 0 ? 'text-up' : score < 0 ? 'text-down' : 'text-muted'
            }`}
          >
            {score}
          </span>
          <button
            onClick={() => onVote(-1)}
            aria-label="Down"
            className={`rounded-md px-1.5 leading-none ${
              myVote === -1 ? 'text-down' : 'text-muted hover:text-ink'
            }`}
          >
            ▼
          </button>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="font-semibold">
              <span aria-hidden className="mr-1">
                {meta.emoji}
              </span>
              {event.title}
            </h3>
            <span className="rounded-full bg-paper px-2 py-0.5 text-xs text-muted">
              {prettyDate(event.starts_on)}
              {time ? ` · ${time}` : ''}
            </span>
          </div>

          {event.description ? (
            <p className="mt-2 text-sm whitespace-pre-wrap text-ink">{event.description}</p>
          ) : null}

          <div className="mt-3 flex items-center gap-2 text-xs text-muted">
            <Avatar
              profile={{ display_name: event.author_name, avatar_url: event.author_avatar }}
              size={20}
            />
            <span>{event.author_name ?? 'Someone'}</span>
            {event.ups + event.downs > 0 ? (
              <span>
                · {event.ups} up, {event.downs} down
              </span>
            ) : null}
            {canDelete ? (
              <span className="ml-auto">
                {confirming ? (
                  <span className="flex items-center gap-2">
                    <button onClick={onDelete} className="font-medium text-down">
                      Delete
                    </button>
                    <button onClick={() => setConfirming(false)} className="hover:text-ink">
                      Keep
                    </button>
                  </span>
                ) : (
                  <button onClick={() => setConfirming(true)} className="hover:text-ink">
                    Remove
                  </button>
                )}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  )
}
