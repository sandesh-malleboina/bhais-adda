'use client'
import { useRef, useState } from 'react'
import { kindOf } from '@/lib/events'
import { burstAt } from '@/lib/confetti'
import QrCanvas from './QrCanvas'
import {
  detectKind,
  isUsableLink,
  linkMeta,
  linksFromLegacy,
  parseLinks,
  type EventLink,
} from '@/lib/links'
import {
  downloadIcs,
  icsFor,
  isSafeLink,
  journeyEmbedUrl,
  linkifyParts,
  pickMediaUrl,
  prettyDate,
  prettyTime,
  relativeDay,
  spotifyEmbed,
  venueSearchUrl,
  youtubeEmbedUrl,
  youtubeId,
} from '@/lib/geo'
import type { EventRow, Rsvp } from '@/lib/types'
import { Avatar } from './AppShell'

export default function EventCard({
  event,
  rsvps,
  myVote,
  meId,
  myPin,
  canDelete,
  canEdit,
  past,
  onVote,
  onDelete,
  onEdit,
  onCome,
  onGhostToggle,
}: {
  event: EventRow
  rsvps: Rsvp[]
  myVote: -1 | 1 | 0
  meId: string
  myPin: { lat: number; lng: number } | null
  canDelete: boolean
  canEdit: boolean
  past: boolean
  onVote: (value: 1 | -1) => void
  onDelete: () => void
  onEdit: () => void
  onCome: () => Promise<string | null>
  onGhostToggle: (userId: string, ghosted: boolean) => void
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [confirmingCome, setConfirmingCome] = useState(false)
  const [coming, setComing] = useState(false)
  const [comeError, setComeError] = useState<string | null>(null)
  // One panel at a time. Three independent booleans let every panel be open at
  // once, stacking embeds down the card and giving no clue which chip you tapped.
  const [panel, setPanel] = useState<'journey' | 'video' | 'pay' | null>(null)
  const [ghostPanel, setGhostPanel] = useState(false)
  const comeBtn = useRef<HTMLButtonElement>(null)

  const meta = kindOf(event.kind)
  const time = prettyTime(event.starts_at)
  const score = event.ups - event.downs
  const iAmComing = rsvps.some((r) => r.user_id === meId)
  // The links list, or the legacy columns for anything saved before migration
  // 005. A media link pasted straight into the description still counts, which
  // is how most people actually share a trailer.
  const stored = parseLinks(event.links)
  const links = stored.length ? stored : linksFromLegacy(event)
  const pastedMedia = pickMediaUrl(null, event.description)
  const allLinks: EventLink[] =
    pastedMedia && !links.some((l) => l.url === pastedMedia)
      ? [...links, { kind: detectKind(pastedMedia), url: pastedMedia }]
      : links

  const embedded = allLinks.find((l) => l.kind === 'video' || l.kind === 'music') ?? null
  const mediaUrl = embedded?.url ?? null
  const payLink = allLinks.find((l) => l.kind === 'pay')?.url ?? null
  const ytId = mediaUrl ? youtubeId(mediaUrl) : null
  const spotify = !ytId && mediaUrl ? spotifyEmbed(mediaUrl) : null
  // Everything that is not the one embedded player and not the pay link is a
  // plain chip that navigates away.
  const plainLinks = allLinks.filter(
    (l) => l.url !== mediaUrl && l.kind !== 'pay' && isUsableLink(l.url, l.kind)
  )
  const isAuthor = event.author_id === meId
  const ghosts = rsvps.filter((r) => r.ghosted)

  async function come() {
    setComing(true)
    const rect = comeBtn.current?.getBoundingClientRect()
    const failure = await onCome()
    setComing(false)
    if (failure) setComeError(failure)
    else if (rect) burstAt(rect.left + rect.width / 2, rect.top + rect.height / 2)
    setConfirmingCome(false)
  }

  function toggle(next: 'journey' | 'video' | 'pay') {
    setPanel((current) => (current === next ? null : next))
  }

  const chip =
    'inline-flex items-center gap-1 rounded-full bg-paper px-2.5 py-1 text-xs text-ink transition-colors hover:bg-accent-soft hover:text-accent'
  // The open one is unmistakable: filled, accent text, ringed.
  const chipOpen =
    'inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent ring-1 ring-accent/40 transition-colors'

  return (
    <article
      className={`animate-rise rounded-card border border-line bg-surface p-4 ${past ? 'opacity-80' : ''}`}
    >
      <div className="flex gap-3">
        <div className="flex w-10 shrink-0 flex-col items-center gap-1">
          <button onClick={() => onVote(1)} aria-label="Up"
            className={`rounded-md px-1.5 leading-none ${myVote === 1 ? 'text-up' : 'text-muted hover:text-ink'}`}>
            <span key={`u${myVote}`} className={myVote === 1 ? 'arrow-pop inline-block' : 'inline-block'}>▲</span>
          </button>
          <span className={`text-sm font-semibold ${score > 0 ? 'text-up' : score < 0 ? 'text-down' : 'text-muted'}`}>
            <span key={score} className="score-in">{score}</span>
          </span>
          <button onClick={() => onVote(-1)} aria-label="Down"
            className={`rounded-md px-1.5 leading-none ${myVote === -1 ? 'text-down' : 'text-muted hover:text-ink'}`}>
            <span key={`d${myVote}`} className={myVote === -1 ? 'arrow-pop inline-block' : 'inline-block'}>▼</span>
          </button>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="font-semibold">
              <span aria-hidden className="mr-1">{meta.emoji}</span>
              {event.title}
            </h3>
            <span className="rounded-full bg-paper px-2 py-0.5 text-xs text-muted">
              {prettyDate(event.starts_on)}{time ? ` · ${time}` : ''}
            </span>
            {!past ? (
              <span className={`rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent ${
                relativeDay(event.starts_on) === 'today' ? 'today-pulse' : ''
              }`}>
                {relativeDay(event.starts_on)}
              </span>
            ) : null}
            {event.edited_at ? <span className="text-[10px] text-muted">edited</span> : null}
          </div>

          {event.description ? (
            <p className="mt-2 text-sm whitespace-pre-wrap break-words text-ink">
              {linkifyParts(event.description).map((part, i) =>
                part.href ? (
                  <a
                    key={i}
                    href={part.href}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-accent underline underline-offset-2"
                  >
                    {part.text}
                  </a>
                ) : (
                  <span key={i}>{part.text}</span>
                )
              )}
            </p>
          ) : null}

          {/* Extras — each chip exists only when the author filled it in. */}
          {event.venue || ytId || spotify || plainLinks.length > 0 || payLink ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {event.venue ? (
                <button
                  onClick={() => toggle('journey')}
                  aria-expanded={panel === 'journey'}
                  className={`${panel === 'journey' ? chipOpen : chip} max-w-full`}
                >
                  {/* A full address is long enough to push the chip row past a
                      phone's width, and a chip cannot wrap inside itself. */}
                  <span className="truncate">📍 {event.venue}</span>
                  <span aria-hidden>{panel === 'journey' ? '▴' : '▾'}</span>
                </button>
              ) : null}
              {ytId || spotify ? (
                <button
                  onClick={() => toggle('video')}
                  aria-expanded={panel === 'video'}
                  className={panel === 'video' ? chipOpen : chip}
                >
                  {ytId ? '▶️ video' : '🎵 music'} {panel === 'video' ? '▴' : '▾'}
                </button>
              ) : null}
              {payLink ? (
                <button
                  onClick={() => toggle('pay')}
                  aria-expanded={panel === 'pay'}
                  className={panel === 'pay' ? chipOpen : chip}
                >
                  💸 settle up {panel === 'pay' ? '▴' : '▾'}
                </button>
              ) : null}
              {plainLinks.map((l) => {
                const meta = linkMeta(l.kind)
                return (
                  <a
                    key={l.url}
                    href={l.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className={`${chip} max-w-full`}
                    title={meta.long}
                  >
                    <span className="truncate">
                      {meta.emoji} {meta.label}
                    </span>
                  </a>
                )
              })}
            </div>
          ) : null}

          {panel === 'video' && ytId ? (
            <div className="animate-rise mt-2 overflow-hidden rounded-lg border border-line">
              <iframe
                src={youtubeEmbedUrl(ytId)}
                title="Video"
                className="aspect-video w-full border-0"
                loading="lazy"
                allow="accelerometer; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : null}

          {panel === 'video' && spotify ? (
            <div className="animate-rise mt-2 overflow-hidden rounded-xl">
              <iframe
                src={spotify.src}
                title="Music"
                className="w-full border-0"
                style={{ height: spotify.tall ? 352 : 152 }}
                loading="lazy"
                allow="encrypted-media"
              />
            </div>
          ) : null}

          {panel === 'pay' && payLink ? (
            <div className="animate-rise mt-2 flex flex-col items-center gap-2 rounded-lg border border-line bg-surface p-3">
              <QrCanvas value={payLink} />
              <p className="text-xs text-muted">scan to pay, or</p>
              <a
                href={payLink}
                target="_blank"
                rel="noreferrer noopener"
                className="rounded-full bg-accent px-4 py-1.5 text-xs font-medium text-white"
              >
                open the payment link
              </a>
            </div>
          ) : null}

          {/* Journey preview: keyless Google embed, loaded only when opened. */}
          {panel === 'journey' && event.venue ? (
            <div className="animate-rise mt-2 overflow-hidden rounded-lg border border-line">
              <iframe
                src={journeyEmbedUrl(event.venue, myPin)}
                title={`Route to ${event.venue}`}
                className="h-52 w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
              <a
                href={venueSearchUrl(event.venue)}
                target="_blank" rel="noreferrer noopener"
                className="block bg-paper px-3 py-1.5 text-center text-xs text-accent hover:underline"
              >
                open in Google Maps →
              </a>
            </div>
          ) : null}

          {/* Coming — one-time, enforced by the database. */}
          {!past ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {iAmComing ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-3 py-1.5 text-xs font-medium text-accent">
                  ✅ you&apos;re locked in
                </span>
              ) : confirmingCome ? (
                <span className="animate-rise inline-flex flex-wrap items-center gap-2 rounded-lg bg-paper px-3 py-2 text-xs">
                  <span>one tap and you&apos;re in for real — no take-backs. flake and the board marks you 👻.</span>
                  <button ref={comeBtn} onClick={come} disabled={coming}
                    className="rounded-full bg-accent px-3 py-1 font-medium text-white disabled:opacity-50">
                    {coming ? '…' : 'bet, lock it'}
                  </button>
                  <button onClick={() => setConfirmingCome(false)} className="text-muted hover:text-ink">
                    nvm
                  </button>
                </span>
              ) : (
                <button onClick={() => setConfirmingCome(true)}
                  className="rounded-full border border-accent px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent-soft">
                  🙋 I&apos;m pulling up
                </button>
              )}
              <button
                onClick={() => downloadIcs(`${event.title.slice(0, 30)}.ics`, icsFor(event))}
                className="rounded-full border border-line px-3 py-1.5 text-xs transition-colors hover:bg-accent-soft hover:text-accent"
                title="Add to your calendar"
                aria-label="Add to your calendar"
              >
                🗓️
              </button>
              {rsvps.length > 0 ? <ComingFaces rsvps={rsvps} /> : null}
              {comeError ? <span className="text-xs text-down">{comeError}</span> : null}
            </div>
          ) : rsvps.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
              <ComingFaces rsvps={rsvps} showGhosts />
              {isAuthor ? (
                <button onClick={() => setGhostPanel((v) => !v)} className="text-accent hover:underline">
                  {ghostPanel ? 'done' : ghosts.length ? 'edit the ghosts' : 'name the ghosts'}
                </button>
              ) : null}
            </div>
          ) : null}

          {/* Author's after-event attendance panel. */}
          {ghostPanel && isAuthor && past ? (
            <div className="animate-rise mt-2 space-y-1 rounded-lg bg-paper p-2">
              <p className="text-xs text-muted">who said yes and ghosted?</p>
              {rsvps.map((r) => (
                <label key={r.user_id} className="flex items-center gap-2 py-0.5 text-sm">
                  <input
                    type="checkbox"
                    checked={r.ghosted}
                    onChange={(e) => onGhostToggle(r.user_id, e.target.checked)}
                    className="accent-accent"
                  />
                  <Avatar profile={r} size={20} />
                  <span className="min-w-0 truncate">{r.display_name ?? 'someone'}</span>
                  {r.ghosted ? <span aria-hidden className="ghost-in">👻</span> : null}
                </label>
              ))}
            </div>
          ) : null}

          <div className="mt-3 flex items-center gap-2 text-xs text-muted">
            <Avatar profile={{ display_name: event.author_name, avatar_url: event.author_avatar }} size={20} />
            <span>{event.author_name ?? 'someone'}</span>
            {event.ups + event.downs > 0 ? <span>· {event.ups} up, {event.downs} down</span> : null}
            <span className="ml-auto flex items-center gap-3">
              {canEdit && !past ? (
                <button onClick={onEdit} className="hover:text-ink">edit</button>
              ) : null}
              {canDelete ? (
                confirmingDelete ? (
                  <span className="flex items-center gap-2">
                    <button onClick={onDelete} className="font-medium text-down">delete</button>
                    <button onClick={() => setConfirmingDelete(false)} className="hover:text-ink">keep</button>
                  </span>
                ) : (
                  <button onClick={() => setConfirmingDelete(true)} className="hover:text-ink">remove</button>
                )
              ) : null}
            </span>
          </div>
        </div>
      </div>
    </article>
  )
}

function ComingFaces({ rsvps, showGhosts = false }: { rsvps: Rsvp[]; showGhosts?: boolean }) {
  const shown = rsvps.slice(0, 6)
  return (
    <span className="inline-flex items-center gap-1">
      <span className="flex -space-x-1.5">
        {shown.map((r) => (
          <span key={r.user_id} className={`relative rounded-full ring-2 ring-surface ${showGhosts && r.ghosted ? 'opacity-50' : ''}`}
            title={`${r.display_name ?? 'someone'}${showGhosts && r.ghosted ? ' — ghosted 👻' : ''}`}>
            <Avatar profile={r} size={20} />
            {showGhosts && r.ghosted ? (
              <span className="absolute -right-1 -top-1 text-[10px]">👻</span>
            ) : null}
          </span>
        ))}
      </span>
      <span className="text-xs text-muted">
        {rsvps.length} locked in{rsvps.length > shown.length ? ` (+${rsvps.length - shown.length})` : ''}
      </span>
    </span>
  )
}
