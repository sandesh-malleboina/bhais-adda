'use client'
import { useEffect } from 'react'
import { planNavigation, planPopState } from '@/lib/nav-direction'

/**
 * Decides the slide direction at the moment a link is clicked.
 *
 * Capture phase on the document, so it runs before React's own handler and
 * before the router changes the URL — which is the only point where both the
 * path being left and the path being opened are known for sure.
 *
 * Lives in layout.tsx because navigation never remounts a layout.
 */
export default function NavTracker() {
  useEffect(() => {
    function onClick(event: MouseEvent) {
      // Let the browser handle anything that isn't a plain left-click on a
      // same-tab, same-origin link.
      if (event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return
      const url = new URL(anchor.href, window.location.href)
      if (url.origin !== window.location.origin) return
      planNavigation(url.pathname)
    }

    document.addEventListener('click', onClick, true)
    window.addEventListener('popstate', planPopState)
    return () => {
      document.removeEventListener('click', onClick, true)
      window.removeEventListener('popstate', planPopState)
    }
  }, [])

  return null
}
