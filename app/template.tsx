'use client'
import { usePathname } from 'next/navigation'
import { useMemo } from 'react'

/**
 * Page transitions.
 *
 * template.tsx (rather than layout.tsx) because Next remounts a template on
 * every navigation, which is exactly when we want to animate. The direction is
 * real rather than decorative: screens have a left-to-right order matching the
 * nav, so moving right slides in from the right and moving back slides in from
 * the left. It reads the same on a phone and on a desktop, because it is driven
 * by which screen you went to, not by a gesture that only exists on one of them.
 *
 * lastRank lives at module scope on purpose. The component is remounted on each
 * navigation, so a ref or state would be reset before it could tell us where we
 * came from; a module variable survives client-side navigation for the life of
 * the tab.
 */
const ORDER: { match: (path: string) => boolean; rank: number }[] = [
  { match: (p) => p === '/', rank: 0 },
  { match: (p) => p.startsWith('/c/'), rank: 1 },
  { match: (p) => p === '/admin', rank: 2 },
  { match: (p) => p === '/me', rank: 3 },
]

let lastRank: number | null = null

function rankOf(path: string): number {
  return ORDER.find((o) => o.match(path))?.rank ?? -1
}

export default function Template({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  const animation = useMemo(() => {
    const rank = rankOf(pathname)
    const from = lastRank
    if (rank >= 0) lastRank = rank
    // First paint of the tab, or a screen outside the ordered set (sign-in,
    // join, legal): fade only, since there is no "direction" to speak of.
    if (from === null || rank < 0 || from < 0 || rank === from) return 'page-fade'
    return rank > from ? 'page-from-right' : 'page-from-left'
  }, [pathname])

  return <div className={`page-shell ${animation}`}>{children}</div>
}
