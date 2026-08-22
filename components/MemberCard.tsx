'use client'
import { useState } from 'react'
import type { CommunityMember } from '@/lib/types'
import { directionsUrl, hasPin, haversineKm, isTodayOrLater, prettyDate, prettyKm } from '@/lib/geo'
import { Avatar } from './AppShell'

export default function MemberCard({
  member,
  isMe,
  myPin,
  shareSlug,
  canKick,
  onKick,
  onClose,
}: {
  member: CommunityMember
  isMe: boolean
  myPin: { lat: number; lng: number } | null
  shareSlug: string | null
  canKick: boolean
  onKick: () => void
  onClose: () => void
}) {
  const [kickArmed, setKickArmed] = useState(false)
  const [copied, setCopied] = useState(false)
  const [linkCopied, setLinkCopied] = useState(false)
  const away = member.away_until && isTodayOrLater(member.away_until)
  const km =
    !isMe && myPin && hasPin(member)
      ? haversineKm(myPin.lat, myPin.lng, member.lat as number, member.lng as number)
      : null

  async function copyMemberLink() {
    if (!shareSlug) return
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/?c=${shareSlug}&m=${member.user_id}`
      )
      setLinkCopied(true)
      setTimeout(() => setLinkCopied(false), 1600)
    } catch {
      /* clipboard blocked */
    }
  }
  const since = new Date(member.joined_at).toLocaleDateString('en-IN', {
    month: 'short',
    year: 'numeric',
  })

  async function copyPin() {
    if (!hasPin(member)) return
    try {
      await navigator.clipboard.writeText(`${member.lat}, ${member.lng}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      /* clipboard blocked — the Directions link still works */
    }
  }

  return (
    <div className="animate-rise rounded-card border border-line bg-surface p-4 shadow-lg">
      <div className="flex items-start gap-3">
        <div className="relative shrink-0">
          <Avatar profile={member} size={52} />
          {member.emoji ? (
            <span className="absolute -bottom-1 -right-1 rounded-full bg-surface p-0.5 text-base shadow">
              {member.emoji}
            </span>
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate font-semibold">{member.display_name}</h3>
            {isMe ? (
              <span className="rounded-full bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent">
                you
              </span>
            ) : null}
            {member.role === 'leader' ? (
              <span className="rounded-full bg-paper px-1.5 py-0.5 text-[10px] font-medium text-muted">
                leader
              </span>
            ) : null}
          </div>
          {member.status ? (
            <p className="mt-0.5 text-sm whitespace-pre-wrap text-ink">{member.status}</p>
          ) : null}
          <p className="mt-1 text-xs text-muted">
            {member.area_label || 'somewhere in the city'}
            {km != null ? ` · ${prettyKm(km)} away` : ''} · og since {since}
          </p>
          {away ? (
            <p className="mt-1 inline-flex rounded-full bg-paper px-2 py-0.5 text-xs text-muted">
              ✈️ MIA till {prettyDate(member.away_until as string)}
            </p>
          ) : null}
        </div>
        <button
          onClick={onClose}
          aria-label="Close"
          className="-mr-1 -mt-1 rounded-full px-2 py-1 text-muted hover:bg-paper hover:text-ink"
        >
          ✕
        </button>
      </div>

      {canKick && !isMe ? (
        <div className="mt-2 text-right text-xs">
          {kickArmed ? (
            <span className="inline-flex items-center gap-2">
              <span className="text-muted">kick them from the adda?</span>
              <button onClick={onKick} className="font-medium text-down">kick</button>
              <button onClick={() => setKickArmed(false)} className="text-muted hover:text-ink">nvm</button>
            </span>
          ) : (
            <button onClick={() => setKickArmed(true)} className="text-muted hover:text-down">
              kick someone out…
            </button>
          )}
        </div>
      ) : null}

      {hasPin(member) ? (
        // Two rows, not one: three buttons side by side has no safe minimum
        // width — on a narrow phone their combined min-content overflows this
        // card and spills past the screen edge, since none of them can shrink
        // below their own label. Splitting the primary action onto its own
        // full-width row means only two short buttons ever have to share one.
        <div className="mt-3 flex flex-col gap-2">
          <a
            href={directionsUrl(member.lat as number, member.lng as number)}
            target="_blank"
            rel="noreferrer"
            className="rounded-full bg-accent px-3 py-2 text-center text-sm font-medium text-white hover:opacity-90"
          >
            take me there
          </a>
          <div className="flex gap-2">
            <button
              onClick={copyPin}
              className="flex-1 rounded-full border border-line px-3 py-2 text-sm text-muted hover:bg-paper hover:text-ink"
            >
              {copied ? 'copied' : 'copy pin'}
            </button>
            <button
              onClick={copyMemberLink}
              title="Copy a link that opens the map with this card"
              className="shrink-0 rounded-full border border-line px-3 py-2 text-sm text-muted hover:bg-paper hover:text-ink"
            >
              {linkCopied ? '✓' : '🔗'}
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-3 rounded-lg bg-paper px-3 py-2 text-xs text-muted">
          {member.display_name.split(' ')[0]} is off the grid 🫥
        </p>
      )}
    </div>
  )
}
