'use client'
import { useState } from 'react'
import { EVENT_KINDS, kindOf, type EventKind } from '@/lib/events'
import { isSafeLink, todayISO } from '@/lib/geo'
import type { EventRow } from '@/lib/types'

export type NewEvent = {
  kind: EventKind
  title: string
  description: string
  starts_on: string
  starts_at: string | null
  venue: string | null
  link: string | null
  pay_link: string | null
  photos_link: string | null
}

/**
 * Composer for new plans, and (via `initial`) the editor for existing ones.
 * The four extras stay behind a "+ details" toggle so the fast path is still
 * chip → title → post.
 */
export default function EventComposer({
  initial,
  onPost,
  onCancel,
}: {
  initial?: EventRow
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
  const [extrasOpen, setExtrasOpen] = useState(
    Boolean(initial?.venue || initial?.link || initial?.pay_link || initial?.photos_link)
  )
  const [venue, setVenue] = useState(initial?.venue ?? '')
  const [link, setLink] = useState(initial?.link ?? '')
  const [payLink, setPayLink] = useState(initial?.pay_link ?? '')
  const [photosLink, setPhotosLink] = useState(initial?.photos_link ?? '')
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
    setVenue('')
    setLink('')
    setPayLink('')
    setPhotosLink('')
    setExtrasOpen(false)
    setError(null)
    setOpen(false)
    onCancel?.()
  }

  async function submit() {
    if (!title.trim()) {
      setError('Give it a title.')
      return
    }
    for (const [value, allowUpi, label] of [
      [link, false, 'booking link'],
      [payLink, true, 'payment link'],
      [photosLink, false, 'photos link'],
    ] as const) {
      if (value.trim() && !isSafeLink(value, allowUpi)) {
        setError(`That ${label} doesn't look like a link (${allowUpi ? 'https:// or upi://' : 'https://'}).`)
        return
      }
    }
    setBusy(true)
    const failure = await onPost({
      kind,
      title: title.trim(),
      description: description.trim(),
      starts_on: date,
      starts_at: time || null,
      venue: venue.trim() || null,
      link: link.trim() || null,
      pay_link: payLink.trim() || null,
      photos_link: photosLink.trim() || null,
    })
    setBusy(false)
    if (failure) setError(failure)
    else reset()
  }

  const extraInput =
    'w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent'

  return (
    <div className="rounded-card border border-line bg-surface p-3">
      {!editing || open ? (
        <div className="flex flex-wrap gap-1.5">
          {EVENT_KINDS.map((k) => (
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
            placeholder={meta.bodyHint}
            rows={3}
            className={`${extraInput} resize-y`}
          />
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
            />
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
            />
            <span className="text-xs text-muted">time optional</span>
          </div>

          <button
            onClick={() => setExtrasOpen((v) => !v)}
            className="text-sm text-accent hover:underline"
          >
            {extrasOpen ? '− details' : '+ details (place, tickets, split, photos)'}
          </button>

          {extrasOpen ? (
            <div className="space-y-2 rounded-lg bg-paper/60 p-2">
              <input value={venue} onChange={(e) => setVenue(e.target.value)}
                placeholder="📍 Place — e.g. Play Arena, Sarjapur" className={extraInput} />
              <input value={link} onChange={(e) => setLink(e.target.value)}
                placeholder="🎟️ Any link — BookMyShow, turf, YouTube, Spotify…" className={extraInput} />
              <input value={payLink} onChange={(e) => setPayLink(e.target.value)}
                placeholder="💸 Split / payment link (GPay, PhonePe)" className={extraInput} />
              <input value={photosLink} onChange={(e) => setPhotosLink(e.target.value)}
                placeholder="📷 Photos link (add it after, works too)" className={extraInput} />
              <p className="text-xs text-muted">all optional. skip what you don&apos;t care about.</p>
            </div>
          ) : null}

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
    </div>
  )
}
