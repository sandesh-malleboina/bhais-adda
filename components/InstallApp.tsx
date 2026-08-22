'use client'
import { useEffect, useState } from 'react'

/**
 * "Install this as an app."
 *
 * Two completely different worlds, so this renders two different things:
 *
 * - Chromium (Android, Windows, ChromeOS, desktop Chrome/Edge) fires
 *   `beforeinstallprompt`. We keep that event and replay it on click, which is
 *   the only way to open the real install dialog — it cannot be triggered
 *   cold.
 * - WebKit on iOS and iPadOS has no programmatic install at all. Safari only
 *   installs via Share → Add to Home Screen, and no API can open that sheet.
 *   So there the button explains the gesture instead of pretending to do it.
 *
 * Desktop Safari on macOS is its own case again: it installs via File → Add to
 * Dock, also not scriptable, so it gets the same instructional treatment.
 */

type Mode = 'hidden' | 'prompt' | 'ios' | 'mac-safari'

type InstallEvent = Event & { prompt: () => Promise<void> }

function alreadyInstalled(): boolean {
  if (window.matchMedia('(display-mode: standalone)').matches) return true
  // iOS Safari's own non-standard flag, still the only signal there.
  return Boolean((window.navigator as unknown as { standalone?: boolean }).standalone)
}

function detectFallback(): Mode {
  const ua = window.navigator.userAgent
  const isIOS = /iPad|iPhone|iPod/.test(ua) ||
    // iPadOS 13+ reports as a Mac; the touch points give it away.
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  if (isIOS) return 'ios'
  const isSafari = /Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR/.test(ua)
  if (isSafari && /Macintosh/.test(ua)) return 'mac-safari'
  return 'hidden'
}

export default function InstallApp({ tone = 'light' }: { tone?: 'light' | 'plain' }) {
  const [mode, setMode] = useState<Mode>('hidden')
  const [event, setEvent] = useState<InstallEvent | null>(null)
  const [showHow, setShowHow] = useState(false)

  useEffect(() => {
    if (alreadyInstalled()) return

    const onPrompt = (e: Event) => {
      // Chromium shows its own mini-infobar otherwise; we want our button to be
      // the single entry point.
      e.preventDefault()
      setEvent(e as InstallEvent)
      setMode('prompt')
    }
    window.addEventListener('beforeinstallprompt', onPrompt)

    // If the event never arrives we may still be on a browser that installs by
    // hand. Give Chromium a moment to fire first so we don't flash the wrong UI.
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

  if (mode === 'hidden') return null

  const chip =
    tone === 'light'
      ? 'rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium hover:bg-paper'
      : 'rounded-full border border-line px-3 py-1.5 text-xs text-muted hover:bg-paper hover:text-ink'

  if (mode === 'prompt') {
    return (
      <button
        onClick={async () => {
          try {
            await event?.prompt()
          } catch {
            /* the user dismissed it, or it was already consumed */
          }
          setEvent(null)
          setMode('hidden')
        }}
        className={chip}
      >
        📲 install the app
      </button>
    )
  }

  const how =
    mode === 'ios'
      ? ['tap the Share button in Safari', 'scroll down to “Add to Home Screen”', 'tap Add']
      : ['open the File menu in Safari', 'choose “Add to Dock”', 'click Add']

  return (
    <span className="relative inline-block">
      <button onClick={() => setShowHow((v) => !v)} className={chip}>
        📲 install the app
      </button>
      {showHow ? (
        <span className="animate-rise absolute bottom-full left-0 z-[700] mb-2 block w-64 rounded-card border border-line bg-surface p-3 text-left shadow-lg">
          <span className="block text-xs font-medium">
            {mode === 'ios' ? 'on iPhone and iPad' : 'in Safari on Mac'}
          </span>
          <span className="mt-1 block text-xs text-muted">
            Safari does not let a website open the install dialog itself, so it is three taps:
          </span>
          <ol className="mt-2 list-inside list-decimal text-xs text-ink">
            {how.map((step) => (
              <li key={step} className="py-0.5">{step}</li>
            ))}
          </ol>
        </span>
      ) : null}
    </span>
  )
}
