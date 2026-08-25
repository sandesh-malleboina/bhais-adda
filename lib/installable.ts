'use client'
import { useEffect, useState } from 'react'

/**
 * Whether — and how — this browser can install the app, kept in one place so
 * `InstallApp` (the button itself) and the onboarding deck's last card (which
 * needs to know whether there's an install choice worth presenting at all,
 * before it renders one) agree on the answer without duplicating the
 * platform detection twice.
 */
export type InstallMode = 'hidden' | 'prompt' | 'ios' | 'mac-safari'
export type InstallEvent = Event & { prompt: () => Promise<void> }

function alreadyInstalled(): boolean {
  if (window.matchMedia('(display-mode: standalone)').matches) return true
  // iOS Safari's own non-standard flag, still the only signal there.
  return Boolean((window.navigator as unknown as { standalone?: boolean }).standalone)
}

function detectFallback(): InstallMode {
  const ua = window.navigator.userAgent
  const isIOS = /iPad|iPhone|iPod/.test(ua) ||
    // iPadOS 13+ reports as a Mac; the touch points give it away.
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  if (isIOS) return 'ios'
  const isSafari = /Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR/.test(ua)
  if (isSafari && /Macintosh/.test(ua)) return 'mac-safari'
  return 'hidden'
}

export function useInstallable() {
  const [mode, setMode] = useState<InstallMode>('hidden')
  const [event, setEvent] = useState<InstallEvent | null>(null)

  useEffect(() => {
    if (alreadyInstalled()) return

    const onPrompt = (e: Event) => {
      // Chromium shows its own mini-infobar otherwise; the button is meant
      // to be the single entry point.
      e.preventDefault()
      setEvent(e as InstallEvent)
      setMode('prompt')
    }
    window.addEventListener('beforeinstallprompt', onPrompt)

    // If the event never arrives we may still be on a browser that installs
    // by hand. Give Chromium a moment to fire first so nothing flashes the
    // wrong UI before settling.
    const timer = setTimeout(() => {
      setMode((current) => (current === 'prompt' ? current : detectFallback()))
    }, 1200)

    const onInstalled = () => setMode('hidden')
    window.addEventListener('appinstalled', onInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
      clearTimeout(timer)
    }
  }, [])

  return { mode, event, setEvent, setMode }
}
