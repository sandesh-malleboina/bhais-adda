'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Overlay from './Overlay'
import { supabase } from '@/lib/supabase/browser'
import {
  NOTE_COUNTER_FROM,
  NOTE_MAX,
  clampNote,
  hasNote,
  readDraft,
  tableMissing,
  writeDraft,
} from '@/lib/notes'

/**
 * Your notes. One pad per account, nobody else can read it.
 *
 * It is a plain text box on purpose. Every reason to open it — bring the
 * speaker, ask Rohit about the cab, send the split — is a sentence you want to
 * type and forget, not a form to fill in. So there is no title, no tags, no
 * categories and no save button: it saves itself while you type, and closing it
 * is enough.
 *
 * The row is read from Postgres only when the pad is opened, and written at most
 * once per idle second. The button's dot comes from this device, not a query, so
 * a map load costs nothing extra for having this feature at all.
 */

type SaveState = 'clean' | 'typing' | 'saving' | 'saved' | 'failed' | 'nodb'

const PLACEHOLDER = `stuff you'll forget otherwise —

bring the speaker
ask rohit about the cab
send everyone the split
put up the trek photos
that place in coorg, for december`

export default function Notes({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false)
  // Seeded from this device so the dot is right on the first paint, then kept
  // true by whatever the pad last held.
  const [filled, setFilled] = useState(false)

  useEffect(() => {
    setFilled(hasNote(readDraft(userId)?.body))
  }, [userId])

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="Your notes"
        title="Your notes — only you can see these"
        className="pointer-events-auto relative grid size-8 place-items-center rounded-full border border-line bg-surface/95 shadow-sm backdrop-blur transition-colors hover:border-accent hover:text-accent"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 3.5h9.5L20 8v12.5H6z" />
          <path d="M9 10h8M9 13.5h8M9 17h5" />
        </svg>
        {/* Something in there. Ringed in the surface colour so it reads as a
            badge on the button rather than a speck on the map behind it. */}
        {filled ? (
          <span
            aria-hidden
            className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-surface bg-accent"
          />
        ) : null}
      </button>

      {open ? (
        <NotesPad userId={userId} onClose={() => setOpen(false)} onFilledChange={setFilled} />
      ) : null}
    </>
  )
}

function NotesPad({
  userId,
  onClose,
  onFilledChange,
}: {
  userId: string
  onClose: () => void
  onFilledChange: (filled: boolean) => void
}) {
  const [body, setBody] = useState('')
  const [loading, setLoading] = useState(true)
  const [state, setState] = useState<SaveState>('clean')
  const [error, setError] = useState<string | null>(null)
  // The text a save is racing against, so a save that lands late cannot report
  // "saved" about something the person has already typed past.
  const latest = useRef('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const save = useCallback(
    async (text: string) => {
      setState('saving')
      const { error: failure } = await supabase
        .from('notes')
        .upsert({ user_id: userId, body: text, updated_at: new Date().toISOString() })
      if (failure) {
        // Keep it on the device and say so. The one thing this must never do is
        // lose what somebody typed.
        writeDraft(userId, { body: text, dirty: true })
        setError(failure.message)
        setState(tableMissing(failure.message) ? 'nodb' : 'failed')
        return
      }
      writeDraft(userId, { body: text, dirty: false })
      setError(null)
      // Anything typed while this was in flight keeps its own save scheduled.
      if (latest.current === text) setState('saved')
    },
    [userId]
  )

  // Read the pad, preferring a draft this device failed to save last time.
  useEffect(() => {
    let alive = true
    void (async () => {
      const { data, error: failure } = await supabase
        .from('notes')
        .select('body')
        .eq('user_id', userId)
        .maybeSingle()
      if (!alive) return

      const draft = readDraft(userId)
      const stored = (data?.body as string | undefined) ?? ''
      const start = draft?.dirty ? draft.body : stored

      setBody(start)
      latest.current = start
      setLoading(false)
      if (failure) {
        setError(failure.message)
        if (tableMissing(failure.message)) setState('nodb')
      }
      // A draft that never made it to Postgres gets another go now — unless the
      // table is the thing that is missing, in which case retrying is noise.
      if (draft?.dirty && draft.body !== stored && !(failure && tableMissing(failure.message))) {
        void save(draft.body)
      }
    })()
    return () => {
      alive = false
    }
  }, [userId, save])

  function edit(next: string) {
    const text = clampNote(next)
    setBody(text)
    latest.current = text
    setState('typing')
    onFilledChange(hasNote(text))
    // Written on every keystroke, so nothing is lost to a closed laptop either.
    writeDraft(userId, { body: text, dirty: true })
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void save(text), 800)
  }

  // Closing, switching tabs or leaving must not drop a pending save.
  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
      void save(latest.current)
    }
  }, [save])

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      // Unmounting is the last chance — closing the sheet lands here.
      flush()
    }
  }, [flush])

  const left = NOTE_MAX - body.length

  return (
    <Overlay onClose={onClose} width="sm:max-w-lg">
      <div className="flex items-baseline gap-3 px-4 pb-1 pt-3">
        <h2 className="flex-1 font-semibold">your notes</h2>
        <Status state={state} />
      </div>
      {/* Plain language on purpose. Who can read this is not a place for jokes. */}
      <p className="px-4 pb-3 text-xs text-muted">
        Only you can see this — not your community, not a leader, not the super lead.
      </p>

      {loading ? (
        <div className="mx-4 mb-4 h-[42dvh] animate-pulse rounded-lg bg-paper sm:h-72" />
      ) : (
        <textarea
          value={body}
          onChange={(e) => edit(e.target.value)}
          onBlur={flush}
          autoFocus
          spellCheck
          placeholder={PLACEHOLDER}
          className="mx-4 mb-2 block h-[42dvh] w-[calc(100%-2rem)] resize-none rounded-lg border border-line bg-paper px-3 py-2.5 text-sm leading-relaxed outline-none placeholder:text-muted/70 focus:border-accent sm:h-72"
        />
      )}

      <div className="flex items-center gap-3 px-4 pb-4">
        <p className="flex-1 text-xs text-muted">
          {state === 'nodb'
            ? 'kept on this device — the notes table is not in the database yet (migration 007)'
            : error
              ? 'saved on this phone, not to your account yet — it will retry'
              : 'saves itself, just close it'}
        </p>
        {body.length >= NOTE_COUNTER_FROM ? (
          <span className={`text-xs ${left <= 0 ? 'text-down' : 'text-muted'}`}>{left} left</span>
        ) : null}
        <button
          onClick={onClose}
          className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          done
        </button>
      </div>
    </Overlay>
  )
}

function Status({ state }: { state: SaveState }) {
  if (state === 'saving') return <span className="text-xs text-muted">saving…</span>
  if (state === 'saved') return <span className="text-xs text-up">saved</span>
  if (state === 'failed') return <span className="text-xs text-down">couldn&apos;t save</span>
  if (state === 'nodb') return <span className="text-xs text-muted">on this device only</span>
  return null
}
