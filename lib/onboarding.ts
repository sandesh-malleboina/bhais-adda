/**
 * A local bridge for the onboarding flag, same reason `lib/notes.ts` keeps a
 * draft: `profiles.onboarded_at` doesn't exist until migration 009 is run, and
 * until then a database write to it silently fails. Without something local,
 * finishing the deck wouldn't stick — it would reopen on every navigation,
 * which is a real usability problem here in a way it isn't for notes or chat:
 * this one blocks the whole app until it's dismissed. Once the migration
 * lands, the database column takes over as the real source of truth; this is
 * only ever a bridge, not a replacement.
 */
function key(userId: string): string {
  return `whereto.onboarded.${userId}`
}

export function hasSeenLocally(userId: string): boolean {
  try {
    return window.localStorage.getItem(key(userId)) === '1'
  } catch {
    return false
  }
}

export function markSeenLocally(userId: string): void {
  try {
    window.localStorage.setItem(key(userId), '1')
  } catch {
    /* Storage being unavailable must never block finishing the deck. */
  }
}
