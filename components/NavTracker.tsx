'use client'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { planNavigation, planPopState } from '@/lib/nav-direction'

/**
 * Decides the slide direction the moment a link is clicked — capture phase, so
 * before React's handler and before the router touches the URL, which is the
 * only point where both the path being left and the one being opened are known.
 *
 * Mounted from layout.tsx, which navigation never remounts.
 */
export default function NavTracker() {
  const pathname = usePathname()
  // popstate fires after the URL has changed, so the previous path has to be
  // remembered separately.
  const seen = useRef<string | null>(null)

  useEffect(() => {
    const previous = seen.current
    seen.current = pathname
    void previous
  }, [pathname])

  useEffect(() => {
    // Lets us confirm from the outside that this actually mounted.
    document.documentElement.dataset.navReady = '1'

    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return
      const url = new URL(anchor.href, window.location.href)
      if (url.origin !== window.location.origin) return
      planNavigation(url.pathname)
    }
    function onPop() {
      planPopState(seen.current)
    }

    document.addEventListener('click', onClick, true)
    window.addEventListener('popstate', onPop)
    return () => {
      document.removeEventListener('click', onClick, true)
      window.removeEventListener('popstate', onPop)
    }
  }, [])

  return null
}
