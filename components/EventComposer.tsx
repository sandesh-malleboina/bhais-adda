'use client'
import { useState } from 'react'
import { EVENT_KINDS, PICKABLE_KINDS, kindOf, type EventKind } from '@/lib/events'
import DateTimeField from './DateTimeField'
import { todayISO } from '@/lib/geo'
import {
  LINK_KINDS,
  detectKind,
  isUsableLink,
  linkMeta,
  linksFromLegacy,
  parseLinks,
  type EventLink,
  type LinkKind,
} from '@/lib/links'
import type { EventRow } from '@/lib/types'

export type NewEvent = {
  kind: EventKind
  title: string
  description: string
  starts_on: string
  starts_at: string | null
  venue: string | null
  links: EventLink[]
}

/** A row being edited: an empty url is a row not yet filled in, not a deletion. */
type Draft = { id: number; kind: LinkKind; url: string; auto: boolean }

let nextRowId = 1
function emptyRow(): Draft {
  return { id: nextRowId++, kind: 'other', url: '', auto: true }
}

/**
 * Composer for new plans, and (via `initial`) the editor for existing ones.
 * The fast path is still chip → title → post; links are a list you can ignore.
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
  const [venue, setVenue] = useState(initial?.venue ?? '')
  // Rows in the links list. Existing plans come from `links`, or from the legacy
  // columns for anything saved before migration 005.
  const [rows, setRows] = useState<Draft[]>(() => {
    const existing = initial
      ? parseLinks(initial.links).length
        ? parseLinks(initial.links)
        : linksFromLegacy(initial)
      : []
    const asRows = existing.map((l) => ({ id: nextRowId++, kind: l.kind, url: l.url, auto: false }))
    return asRows.length ? [...asRows, emptyRow()] : [emptyRow()]
  })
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
    setRows([emptyRow()])
    setError(null)
    setOpen(false)
    onCancel?.()
  }

  async function submit() {
    if (!title.trim()) {
      setError('Give it a title.')
      return
    }
    // Empty rows are simply not saved; a filled-in one that is not a link is a
    // mistake worth stopping for, and we can say which one.
    const filled = rows.filter((r) => r.url.trim())
    for (const row of filled) {
      if (!isUsableLink(row.url, row.kind)) {
        const meta = linkMeta(row.kind)
        setError(
          `That ${meta.long} doesn't look like a link (${
            row.kind === 'pay' ? 'https:// or upi://' : 'https://'
          }).`
        )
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
      links: filled.map((r) => ({ kind: r.kind, url: r.url.trim() })),
    })
    setBusy(false)
    if (failure) setError(failure)
    else reset()
  }

  const extraInput =
    'w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent'

  /**
   * Typing a URL re-guesses the kind, but only while the guess has never been
   * overridden — otherwise correcting the kind and then fixing a typo in the URL
   * would silently undo the correction.
   */
  function setUrl(id: number, url: string) {
    setRows((current) => {
      const next = current.map((r) =>
        r.id === id ? { ...r, url, kind: r.auto ? detectKind(url) : r.kind } : r
      )
      // Always keep exactly one trailing blank, so the list grows as it is used
      // and never asks to be "added to" first.
      const filled = next.filter((r) => r.url.trim())
      return [...filled, emptyRow()]
    })
  }

  function setRowKind(id: number, kind: LinkKind) {
    setRows((current) => current.map((r) => (r.id === id ? { ...r, kind, auto: false } : r)))
  }

  function dropRow(id: number) {
    setRows((current) => {
      const kept = current.filter((r) => r.id !== id && r.url.trim())
      return [...kept, emptyRow()]
    })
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

          {/* Place stays a name rather than a link: the journey preview routes
              from the viewer's pin to a search string, which a pasted maps URL
              cannot do. */}
          <label
            className={`flex items-center gap-2 transition-opacity ${
              venue ? 'opacity-100' : 'opacity-60 focus-within:opacity-100'
            }`}
          >
            <span aria-hidden className="w-5 shrink-0 text-center text-base leading-none">📍</span>
            <input
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="place — e.g. Play Arena, Sarjapur"
              aria-label="Place"
              className={extraInput}
            />
          </label>

          {/* One list for every kind of link. Paste and the kind is guessed; the
              picker is there for when the guess is wrong. Rows dim until used,
              and a blank one is always waiting at the end. */}
          <div className="space-y-1.5 rounded-lg bg-paper/60 p-2">
            <p className="px-0.5 text-xs text-muted">
              optional links — paste any and we&apos;ll work out what it is. empty ones are simply
              not saved.
            </p>
            {rows.map((row) => {
              const meta = linkMeta(row.kind)
              const used = Boolean(row.url.trim())
              return (
                <div
                  key={row.id}
                  className={`flex items-center gap-1.5 transition-opacity ${
                    used ? 'opacity-100' : 'opacity-60 focus-within:opacity-100'
                  }`}
                >
                  <span aria-hidden className="w-5 shrink-0 text-center text-base leading-none">
                    {meta.emoji}
                  </span>
                  <input
                    value={row.url}
                    onChange={(e) => setUrl(row.id, e.target.value)}
                    placeholder={used ? meta.long : 'paste a link — tickets, video, playlist, group…'}
                    aria-label="Link"
                    inputMode="url"
                    className={extraInput}
                  />
                  {used ? (
                    <>
                      <select
                        value={row.kind}
                        onChange={(e) => setRowKind(row.id, e.target.value as LinkKind)}
                        aria-label="What kind of link"
                        className="shrink-0 rounded-lg border border-line bg-paper px-2 py-2 text-xs outline-none focus:border-accent"
                      >
                        {LINK_KINDS.map((k) => (
                          <option key={k.kind} value={k.kind}>
                            {k.long}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => dropRow(row.id)}
                        aria-label="Remove this link"
                        className="shrink-0 rounded-full px-2 py-1 text-xs text-muted hover:text-down"
                      >
                        ✕
                      </button>
                    </>
                  ) : null}
                </div>
              )
            })}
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
    </div>
  )
}
