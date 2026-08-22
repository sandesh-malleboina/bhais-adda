'use client'
import { usePathname } from 'next/navigation'
import { animationFor } from '@/lib/nav-direction'

/**
 * Page transitions. template.tsx rather than layout.tsx because Next remounts a
 * template on every navigation, which is exactly when we want to animate.
 *
 * Pure: it reads the previous screen but never records the current one. NavTracker
 * does that from an effect, so this can be rendered as many times as React likes
 * without the direction collapsing to "no movement".
 */
export default function Template({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  return <div className={`page-shell ${animationFor(pathname)}`}>{children}</div>
}
