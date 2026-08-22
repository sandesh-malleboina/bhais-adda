/**
 * Which screen you came from, for the page transition.
 *
 * The rank is written from an effect in a component that layout.tsx keeps
 * mounted, and only ever read during render. That ordering is the whole point:
 * a template is remounted on every navigation, so if it recorded the rank while
 * rendering, React rendering it twice (which it is free to do) meant the second
 * pass compared the new path against itself and concluded nothing had moved —
 * which is exactly what happened, and every navigation came out as a plain fade.
 */
const ORDER: { match: (path: string) => boolean; rank: number }[] = [
  { match: (p) => p === '/', rank: 0 },
  { match: (p) => p.startsWith('/c/'), rank: 1 },
  { match: (p) => p === '/admin', rank: 2 },
  { match: (p) => p === '/me', rank: 3 },
]

/** -1 for screens outside the ordered set: sign-in, join, the legal pages. */
export function rankOf(path: string): number {
  return ORDER.find((o) => o.match(path))?.rank ?? -1
}

let lastRank: number | null = null

export function rememberRank(rank: number): void {
  if (rank >= 0) lastRank = rank
}

export function previousRank(): number | null {
  return lastRank
}

export type PageAnimation = 'page-from-right' | 'page-from-left' | 'page-fade'

export function animationFor(path: string): PageAnimation {
  const rank = rankOf(path)
  const from = previousRank()
  // First paint of the tab, an unranked screen, or no actual movement: fade,
  // because there is no direction to express.
  if (from === null || from < 0 || rank < 0 || rank === from) return 'page-fade'
  return rank > from ? 'page-from-right' : 'page-from-left'
}
