'use client'
import { useState } from 'react'
import { EVENT_KINDS, PICKABLE_KINDS, kindOf, type EventKind } from '@/lib/events'
import DateTimeField from './DateTimeField'
import { todayISO } from '@/lib/geo'
import {
  MAX_ITEMS,
  itemsFromLegacy,
  newItemId,
  parseItems,
  type ItemKind,
  type PlanItem,
} from '@/lib/items'
import ItemBubbles from './items/ItemBubbles'
import ItemMenu from './items/ItemMenu'
import LinkEntry from './items/LinkEntry'
import PlaceEntry from './items/PlaceEntry'
import ItemViewer from './items/ItemViewer'
import type { EventRow } from '@/lib/types'

export type NewEvent = {
  kind: EventKind
  title: string
  description: string
  starts_on: string
  starts_at: string | null
  items: PlanItem[]
}

/**
 * Composer for new plans, and (via `initial`) the editor for existing ones.
 * The fast path is still chip → title → post; attached items are optional and
 * cost one tap to ignore.
 */
export default function EventComposer({
  initial,
  meId,
  mapCenter,
  myPin,
  onPost,
  onCancel,
}: {
  initial?: EventRow
  /** Stamped on each item so we know who may take it off again. */
  meId: string
  /** Where the place map opens before anything is picked — the community's centre. */
  mapCenter: [number, number]
  /** The viewer's own pin, so a place preview can show the route from it. */
  myPin: { lat: number; lng: number } | null
  onPost: (draft: NewEvent) => Promise<string | null>
  onCancel?: () => void
}) {
  const editing = Boolean(initial)
  const [open, setOpen] = useState(editing)
  const [kind, setKind] = useState<EventKind>((initial?.kind as EventKind) ?? 'other')
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [date, setDate] = useState(initial?.starts_on ?? todayISO())
  const [time, setTime] = useState(initial?.starts_at?.slice(0, 5) ?? '')
  // Attached items. An existing plan comes from `items`; anything saved before
  // that migration is read out of `links`, the three legacy columns, or the typed
  // venue — see itemsFromLegacy.
  const [items, setItems] = useState<PlanItem[]>(() => {
    if (!initial) return []
    const stored = parseItems(initial.items)
    return stored.length ? stored : itemsFromLegacy(initial)
  })
  const [menuOpen, setMenuOpen] = useState(false)
  const [entry, setEntry] = useState<ItemKind | null>(null)
  const [viewing, setViewing] = useState<PlanItem | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const meta = kindOf(kind)

  function pickKind(next: EventKind) {
    const nextMeta = kindOf(next)
    setKind(next)
    setOpen(true)
    const previousHints = EVENT_KINDS.map((k) => k.titleHint).filter(Boolean)
    if (!title || previousHints.includes(title)) setTitle(nextMeta.titleHint)
  }

  function reset() {
    setKind('other')
    setTitle('')
    setDescription('')
    setDate(todayISO())
    setTime('')
    setItems([])
    setMenuOpen(false)
    setEntry(null)
    setError(null)
    setOpen(false)
    onCancel?.()
  }

  async function submit() {
    if (!title.trim()) {
      setError('Give it a title.')
      return
    }
    // Nothing to validate here: an item can only be added through a sheet that
    // already refused an unusable URL or an unset pin.
    setBusy(true)
    const failure = await onPost({
      kind,
      title: title.trim(),
      description: description.trim(),
      starts_on: date,
      starts_at: time || null,
      items,
    })
    setBusy(false)
    if (failure) setError(failure)
    else reset()
  }

  const extraInput =
    'w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent'

  function addItem(item: PlanItem) {
    setItems((current) => (current.length >= MAX_ITEMS ? current : [...current, item]))
    setEntry(null)
  }

  function removeItem(id: string) {
    setItems((current) => current.filter((i) => i.id !== id))
    setViewing(null)
  }

  return (
    <div className="rounded-card border border-line bg-surface p-3">
      {!editing || open ? (
        <div className="flex flex-wrap gap-1.5">
          {PICKABLE_KINDS.map((k) => (
            <button
              key={k.key}
              onClick={() => pickKind(k.key)}
              className={`rounded-full px-3 py-1.5 text-sm transition-colors ${
                open && kind === k.key
                  ? 'bg-accent text-white'
                  : 'bg-paper text-ink hover:bg-accent-soft'
              }`}
            >
              <span aria-hidden>{k.emoji}</span> {k.label}
            </button>
          ))}
        </div>
      ) : null}

      {/* The line from the board design: says the whole cost of posting up front. */}
      {!open ? (
        <p className="mt-2 text-xs text-muted">
          tap a chip, name it, drop a date. that&apos;s the whole thing.
        </p>
      ) : null}

      {open ? (
        <div className="mt-3 space-y-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="what's the plan?"
            autoFocus={!editing}
            className={extraInput}
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="details…"
            rows={3}
            className={`${extraInput} resize-y`}
          />
          <div className="flex flex-wrap items-center gap-2">
            <DateTimeField type="date" value={date} onChange={setDate} ariaLabel="Date" />
            <DateTimeField type="time" value={time} onChange={setTime} ariaLabel="Time" />
            <span className="text-xs text-muted">time optional</span>
          </div>

          {/* One control, then the bubbles. Everything about an item is entered
              in its own sheet over the top, so the composer itself stays short
              however much gets attached. */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-accent bg-accent-soft px-3.5 py-2 text-[13px] font-semibold text-accent"
            >
              <span aria-hidden className="text-[15px] leading-none">+</span>
              add to this plan
            </button>
            {items.length === 0 ? (
              <span className="text-xs text-muted">optional · up to {MAX_ITEMS}</span>
            ) : (
              <>
                <ItemBubbles items={items} onOpen={setViewing} showCount={false} />
                <span className="text-xs text-muted">
                  {items.length} of {MAX_ITEMS}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button onClick={reset} className="rounded-full px-3 py-2 text-sm text-muted hover:text-ink">
              nvm
            </button>
            <button
              onClick={submit}
              disabled={busy}
              className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {busy ? 'saving…' : editing ? 'save changes' : 'post it'}
            </button>
          </div>
          {error ? <p className="text-xs text-down">{error}</p> : null}
          {!editing ? (
            <p className="text-xs text-muted">text and links only — nothing to moderate.</p>
          ) : null}
        </div>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="mt-3 w-full rounded-lg border border-dashed border-line py-2.5 text-sm text-muted transition-colors hover:border-accent hover:text-accent"
        >
          Or write a plan from scratch
        </button>
      )}

      {/* The sheets. Each one renders over everything through the shared Overlay,
          so they are mounted here rather than inline in the form. */}
      {menuOpen ? (
        <ItemMenu
          used={items.length}
          onPick={(kind) => {
            setMenuOpen(false)
            setEntry(kind)
          }}
          onClose={() => setMenuOpen(false)}
        />
      ) : null}

      {entry === 'place' ? (
        <PlaceEntry
          fallbackCenter={mapCenter}
          onAdd={(place) => addItem({ id: newItemId(), kind: 'place', ...place, by: meId })}
          onClose={() => setEntry(null)}
        />
      ) : null}

      {entry && entry !== 'place' ? (
        <LinkEntry
          kind={entry}
          onAdd={(url) => addItem({ id: newItemId(), kind: entry, url, by: meId })}
          onSwitchKind={(kind, url) => {
            if (kind === 'place') setEntry('place')
            else addItem({ id: newItemId(), kind, url, by: meId })
          }}
          onClose={() => setEntry(null)}
        />
      ) : null}

      {viewing ? (
        <ItemViewer
          item={viewing}
          myPin={myPin}
          canRemove
          onRemove={() => removeItem(viewing.id)}
          onClose={() => setViewing(null)}
        />
      ) : null}
    </div>
  )
}
