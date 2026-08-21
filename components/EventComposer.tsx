'use client'
import { useState } from 'react'
import { EVENT_KINDS, kindOf, type EventKind } from '@/lib/events'
import { todayISO } from '@/lib/geo'

export type NewEvent = {
  kind: EventKind
  title: string
  description: string
  starts_on: string
  starts_at: string | null
}

export default function EventComposer({
  onPost,
}: {
  onPost: (draft: NewEvent) => Promise<string | null>
}) {
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<EventKind>('other')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [date, setDate] = useState(todayISO())
  const [time, setTime] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const meta = kindOf(kind)

  function pickKind(next: EventKind) {
    const nextMeta = kindOf(next)
    setKind(next)
    setOpen(true)
    // Only prefill while the title is still untouched or is a previous hint.
    const previousHints = EVENT_KINDS.map((k) => k.titleHint).filter(Boolean)
    if (!title || previousHints.includes(title)) setTitle(nextMeta.titleHint)
  }

  function reset() {
    setKind('other')
    setTitle('')
    setDescription('')
    setDate(todayISO())
    setTime('')
    setError(null)
    setOpen(false)
  }

  async function submit() {
    if (!title.trim()) {
      setError('Give it a title.')
      return
    }
    setBusy(true)
    const failure = await onPost({
      kind,
      title: title.trim(),
      description: description.trim(),
      starts_on: date,
      starts_at: time || null,
    })
    setBusy(false)
    if (failure) setError(failure)
    else reset()
  }

  return (
    <div className="rounded-card border border-line bg-surface p-3">
      <div className="flex flex-wrap gap-1.5">
        {EVENT_KINDS.map((k) => (
          <button
            key={k.key}
            onClick={() => pickKind(k.key)}
            className={`rounded-full px-3 py-1.5 text-sm transition ${
              open && kind === k.key
                ? 'bg-accent text-white'
                : 'bg-paper text-ink hover:bg-accent-soft'
            }`}
          >
            <span aria-hidden>{k.emoji}</span> {k.label}
          </button>
        ))}
      </div>

      {open ? (
        <div className="mt-3 space-y-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title"
            autoFocus
            className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={meta.bodyHint}
            rows={3}
            className="w-full resize-y rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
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
            <div className="ml-auto flex gap-2">
              <button onClick={reset} className="rounded-full px-3 py-2 text-sm text-muted hover:text-ink">
                Cancel
              </button>
              <button
                onClick={submit}
                disabled={busy}
                className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {busy ? 'Posting…' : 'Post'}
              </button>
            </div>
          </div>
          {error ? <p className="text-xs text-down">{error}</p> : null}
          <p className="text-xs text-muted">Text only — no photos, no links, nothing to moderate.</p>
        </div>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="mt-3 w-full rounded-lg border border-dashed border-line py-2.5 text-sm text-muted hover:border-accent hover:text-accent"
        >
          Or write a plan from scratch
        </button>
      )}
    </div>
  )
}
