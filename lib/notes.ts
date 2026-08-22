/**
 * The notes pad — one per account, so all of it fits in one row and one column.
 *
 * Everything here is deliberately free of React and of Supabase so the rules
 * about a note (how long it may be, what counts as empty, how a draft survives
 * a failed save) can be read in one place and tested without a browser.
 */

/** Two screens of typing. Long enough for reminders, small enough to stay free. */
export const NOTE_MAX = 4000

/** Past this, the counter appears. Below it, nobody needs to know there is one. */
export const NOTE_COUNTER_FROM = 3500

export type Note = {
  user_id: string
  body: string
  updated_at: string
}

/** Whitespace is not a note. Used for the dot on the button and for "empty". */
export function hasNote(body: string | null | undefined): boolean {
  return Boolean(body && body.trim().length > 0)
}

export function clampNote(body: string): string {
  return body.slice(0, NOTE_MAX)
}

/**
 * The on-device copy.
 *
 * Two jobs, both of which save a request rather than cost one. It keeps the text
 * when a save fails — a note you typed and lost is worse than no notes feature —
 * and it remembers whether there is anything in the pad, so the button can show
 * its dot without the map fetching a row on every load. The pad is read from
 * Postgres only when somebody actually opens it.
 */
type Draft = { body: string; dirty: boolean }

function key(userId: string): string {
  return `whereto.note.${userId}`
}

export function readDraft(userId: string): Draft | null {
  try {
    const raw = window.localStorage.getItem(key(userId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Draft>
    if (typeof parsed.body !== 'string') return null
    return { body: parsed.body, dirty: parsed.dirty === true }
  } catch {
    // Private mode, a full quota, or someone else's JSON in our key. A missing
    // draft is a normal state, so there is nothing to report.
    return null
  }
}

export function writeDraft(userId: string, draft: Draft): void {
  try {
    window.localStorage.setItem(key(userId), JSON.stringify(draft))
  } catch {
    /* Storage being unavailable must never stop someone typing. */
  }
}

/**
 * Whether an error is "the table isn't there yet" rather than a real failure.
 *
 * The pad ships to Vercel the moment it is pushed, but the table only exists
 * after migration 007 is run by hand in the SQL editor. In between, the pad still
 * has to be usable and has to say something true about why nothing is saving —
 * "couldn't save" would be technically right and completely useless.
 */
export function tableMissing(message: string): boolean {
  return /notes/i.test(message) && /(does not exist|schema cache|relation)/i.test(message)
}
