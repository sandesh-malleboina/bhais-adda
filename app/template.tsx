'use client'
import { takeAnimation } from '@/lib/nav-direction'

/**
 * Page transitions. template.tsx rather than layout.tsx because Next remounts a
 * template on every navigation, which is exactly when we want to animate.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className={`page-shell ${takeAnimation()}`}>{children}</div>
}
