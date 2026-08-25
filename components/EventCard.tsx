'use client'
import { useRef, useState } from 'react'
import { kindOf } from '@/lib/events'
import { burstAt } from '@/lib/confetti'
import QrCanvas from './QrCanvas'
import {
  canRemoveItem,
  itemsFromLegacy,
  parseItems,
  type PlanItem,
} from '@/lib/items'
import ItemBubbles from './items/ItemBubbles'
import ItemViewer from './items/ItemViewer'
import Overlay from './Overlay'
import {
  linkifyParts,
  prettyDate,
  prettyTime,
  relativeDay,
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
  onRemoveItem,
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
  /** Removing an attached item. Absent means the viewer may only look. */
  onRemoveItem?: (itemId: string) => void
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [confirmingCome, setConfirmingCome] = useState(false)
  const [coming, setComing] = useState(false)
  const [comeError, setComeError] = useState<string | null>(null)
  // Exactly one item open at a time, and in an overlay rather than inline — an
  // embed stacked inside the card pushed everything below it down the page.
  const [viewing, setViewing] = useState<PlanItem | null>(null)
  const [ghostPanel, setGhostPanel] = useState(false)
  const [showRoster, setShowRoster] = useState(false)
  const comeBtn = useRef<HTMLButtonElement>(null)

  const meta = kindOf(event.kind)
  const time = prettyTime(event.starts_at)
  const score = event.ups - event.downs
  const iAmComing = rsvps.some((r) => r.user_id === meId)
  // Items, or whatever an older plan can be read as — its links array, the
  // three legacy columns, or a typed venue as a place with a name but no pin.
  const stored = parseItems(event.items)
  const items = stored.length ? stored : itemsFromLegacy(event)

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

          {/* Attached items — one row of bubbles, fixed height however many
              there are, in place of a chip row that wrapped to three lines. */}
          {items.length > 0 ? (
            <div className="mt-2.5">
              <ItemBubbles items={items} onOpen={setViewing} />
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
              {rsvps.length > 0 ? <ComingFaces rsvps={rsvps} onOpen={() => setShowRoster(true)} /> : null}
              {comeError ? <span className="text-xs text-down">{comeError}</span> : null}
            </div>
          ) : rsvps.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
              <ComingFaces rsvps={rsvps} showGhosts onOpen={() => setShowRoster(true)} />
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
      {viewing ? (
        <ItemViewer
          item={viewing}
          myPin={myPin}
          addedBy={viewing.by === meId ? 'you' : undefined}
          canRemove={canRemoveItem(viewing, meId, event.author_id, canDelete)}
          onRemove={() => {
            onRemoveItem?.(viewing.id)
            setViewing(null)
          }}
          onClose={() => setViewing(null)}
        />
      ) : null}
      {showRoster ? (
        <RosterList
          title={event.title}
          rsvps={rsvps}
          showGhosts={past}
          onClose={() => setShowRoster(false)}
        />
      ) : null}
    </article>
  )
}

function ComingFaces({
  rsvps,
  showGhosts = false,
  onOpen,
}: {
  rsvps: Rsvp[]
  showGhosts?: boolean
  onOpen: () => void
}) {
  const shown = rsvps.slice(0, 6)
  return (
    <button type="button" onClick={onOpen} className="inline-flex items-center gap-1 hover:opacity-80">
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
      <span className="text-xs text-muted underline decoration-line decoration-dotted underline-offset-2">
        {rsvps.length} locked in{rsvps.length > shown.length ? ` (+${rsvps.length - shown.length})` : ''}
      </span>
    </button>
  )
}

/**
 * Who's actually coming — the names behind the "N locked in" stack. No query of
 * its own: `rsvps` is the same array the card already loaded, this just shows
 * all of it instead of the six-avatar preview.
 */
function RosterList({
  title,
  rsvps,
  showGhosts,
  onClose,
}: {
  title: string
  rsvps: Rsvp[]
  showGhosts: boolean
  onClose: () => void
}) {
  return (
    <Overlay onClose={onClose} width="sm:max-w-sm">
      <div className="flex items-baseline gap-3 px-4 pb-2 pt-3">
        <h2 className="min-w-0 flex-1 truncate font-semibold">who&apos;s coming — {title}</h2>
        <button onClick={onClose} aria-label="Close" className="rounded-full px-2 py-1 text-muted hover:bg-paper">
          ✕
        </button>
      </div>
      <ul className="max-h-[60dvh] overflow-y-auto px-2 pb-3">
        {rsvps.map((r) => (
          <li key={r.user_id} className="flex items-center gap-2.5 rounded-xl px-2 py-1.5">
            <Avatar profile={r} size={28} />
            <span className={`min-w-0 flex-1 truncate text-sm ${showGhosts && r.ghosted ? 'text-muted line-through' : ''}`}>
              {r.display_name ?? 'someone'}
            </span>
            {showGhosts && r.ghosted ? <span aria-hidden className="text-sm">👻</span> : null}
          </li>
        ))}
      </ul>
    </Overlay>
  )
}
