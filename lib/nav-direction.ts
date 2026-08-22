/**
 * Which way the next page should slide in.
 *
 * Two earlier attempts both lost the same race, in opposite directions:
 *
 *  - deciding while the template rendered meant React rendering it twice made
 *    the second pass compare the new path against its own write;
 *  - deciding from an effect in the persistent layout meant `usePathname` there
 *    updated, and its effect committed, *before* the new route's template
 *    mounted — so the template again compared the new path against itself.
 *
 * Both collapsed every navigation to a fade. So the direction is no longer
 * derived from "what changed"; it is decided at the click, where the old path
 * and the destination are both known for certain and nothing has rendered yet.
 */
const ORDER: { match: (path: string) => boolean; rank: number }[] = [
  { match: (p) => p === '/', rank: 0 },
  { match: (p) => p.startsWith('/c/'), rank: 1 },
  { match: (p) => p === '/admin', rank: 2 },
  { match: (p) => p === '/me', rank: 3 },
]

export type PageAnimation = 'page-from-right' | 'page-from-left' | 'page-fade'

/** -1 for screens outside the ordered set: sign-in, join, the legal pages. */
export function rankOf(path: string): number {
  return ORDER.find((o) => o.match(path))?.rank ?? -1
}

let pending: PageAnimation = 'page-fade'
/** The path the template last rendered — the "from" side of a back/forward. */
let renderedPath: string | null = null

function between(fromPath: string, toPath: string): PageAnimation {
  const from = rankOf(fromPath)
  const to = rankOf(toPath)
  if (from < 0 || to < 0 || from === to) return 'page-fade'
  return to > from ? 'page-from-right' : 'page-from-left'
}

/** Called from the click, before anything navigates or renders. */
export function planNavigation(toPath: string): void {
  pending = between(window.location.pathname, toPath)
}

/** Back/forward: the URL has already changed, so compare against what we drew. */
export function planPopState(): void {
  pending = renderedPath ? between(renderedPath, window.location.pathname) : 'page-fade'
}

/** Read once per render, by the template. */
export function animationFor(path: string): PageAnimation {
  const animation = path === renderedPath ? 'page-fade' : pending
  renderedPath = path
  // Consumed: a re-render of the same screen should not slide again.
  pending = 'page-fade'
  return animation
}
