/**
 * Which way the next page slides in.
 *
 * The decision is written onto <html> as a data attribute rather than held in a
 * module variable. Three earlier attempts failed, and the last one most likely
 * because the click listener and the template are separate client entry points:
 * if the bundler does not hoist this module into a chunk they share, each gets
 * its own copy of the variable and the value written by one is invisible to the
 * other. The DOM is one object no matter how the code is split.
 *
 * It is also decided at the click rather than derived from a path change, since
 * both render-time and effect-time comparisons lose a race against the router —
 * see the git history for the two flavours of that bug.
 */
const ORDER: { match: (path: string) => boolean; rank: number }[] = [
  { match: (p) => p === '/', rank: 0 },
  { match: (p) => p.startsWith('/c/'), rank: 1 },
  { match: (p) => p === '/admin', rank: 2 },
  { match: (p) => p === '/me', rank: 3 },
]

export type PageAnimation = 'page-from-right' | 'page-from-left' | 'page-fade'

const ATTR = 'pageAnim'

/** -1 for screens outside the ordered set: sign-in, join, the legal pages. */
export function rankOf(path: string): number {
  return ORDER.find((o) => o.match(path))?.rank ?? -1
}

function between(fromPath: string, toPath: string): PageAnimation {
  const from = rankOf(fromPath)
  const to = rankOf(toPath)
  if (from < 0 || to < 0 || from === to) return 'page-fade'
  return to > from ? 'page-from-right' : 'page-from-left'
}

/** From the click, before the router changes the URL or anything renders. */
export function planNavigation(toPath: string): void {
  document.documentElement.dataset[ATTR] = between(window.location.pathname, toPath)
}

/** Back/forward: the URL has already moved, so compare with what we last drew. */
export function planPopState(previousPath: string | null): void {
  document.documentElement.dataset[ATTR] = previousPath
    ? between(previousPath, window.location.pathname)
    : 'page-fade'
}

/**
 * Pure read. It must not clear the value: React is free to render a template
 * speculatively and throw that render away, and a read with a side effect meant
 * the discarded render ate the direction — so the render that actually
 * committed found nothing and fell back to a fade. That is why navigating to
 * the board never slid while every other screen did: the board's segment
 * re-renders before it commits.
 *
 * Returns a fade during server rendering, which is also what the client's first
 * render produces, so hydration matches.
 */
export function readAnimation(): PageAnimation {
  if (typeof document === 'undefined') return 'page-fade'
  return (document.documentElement.dataset[ATTR] as PageAnimation | undefined) ?? 'page-fade'
}

/** Consume it, from an effect — i.e. only once a render has actually committed. */
export function clearAnimation(): void {
  if (typeof document !== 'undefined') delete document.documentElement.dataset[ATTR]
}
