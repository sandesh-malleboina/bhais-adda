'use client'
import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { rankOf, rememberRank } from '@/lib/nav-direction'

/**
 * Records the screen you are on, after it has rendered. Lives in layout.tsx so
 * it is never remounted by navigation — the template is, which is why the
 * bookkeeping cannot live there.
 */
export default function NavTracker() {
  const pathname = usePathname()
  useEffect(() => {
    rememberRank(rankOf(pathname))
  }, [pathname])
  return null
}
