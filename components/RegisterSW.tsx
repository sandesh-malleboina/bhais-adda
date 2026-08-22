'use client'
import { useEffect } from 'react'

/** Registers the service worker, which is what makes the app installable. */
export default function RegisterSW() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    // Wait for load so registration never competes with the first paint.
    const register = () => {
      void navigator.serviceWorker.register('/sw.js').catch(() => {
        /* unsupported, blocked, or private browsing — the app works regardless */
      })
    }
    if (document.readyState === 'complete') register()
    else window.addEventListener('load', register, { once: true })
  }, [])
  return null
}
