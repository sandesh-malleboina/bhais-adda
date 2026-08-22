'use client'
import { useEffect } from 'react'
import { clearAnimation, readAnimation } from '@/lib/nav-direction'

/**
 * Page transitions. template.tsx rather than layout.tsx because Next remounts a
 * template on every navigation, which is exactly when we want to animate.
 *
 * The direction is read during render but cleared in an effect, so only a render
 * that actually commits consumes it. Reading and clearing in one step let a
 * speculative, discarded render swallow the value — which is precisely how every
 * navigation to the board ended up as a fade.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  const animation = readAnimation()
  useEffect(() => clearAnimation(), [])
  return <div className={`page-shell ${animation}`}>{children}</div>
}
