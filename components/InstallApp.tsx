'use client'
import { useState } from 'react'
import { useInstallable } from '@/lib/installable'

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
 *
 * The platform detection itself lives in lib/installable.ts — the onboarding
 * deck's last card needs the same answer, to decide whether there's an
 * install choice worth presenting at all before it renders one.
 *
 * `beforeinstallprompt` only ever fires once per page load, and only
 * listeners already attached at that moment see it. Wherever this button
 * might render alongside another consumer of the same event — the header
 * icon and the onboarding deck's last card both live under `AppShell` at
 * once — the caller must pass its single shared `useInstallable()` result
 * down as `installable`, or whichever instance mounts second (the deck,
 * conditionally) misses the event and stays stuck hidden forever. Called
 * standalone (the landing page, before sign-in, is the only listener around)
 * it's safe to omit and let this component track its own.
 */
export default function InstallApp({
  tone = 'light',
  installable,
}: {
  tone?: 'light' | 'plain' | 'icon'
  installable?: ReturnType<typeof useInstallable>
}) {
  const own = useInstallable()
  const { mode, event, setEvent, setMode } = installable ?? own
  const [showHow, setShowHow] = useState(false)

  if (mode === 'hidden') return null

  const chip =
    tone === 'light'
      ? 'rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium hover:bg-paper'
      : tone === 'plain'
        ? 'rounded-full border border-line px-3 py-1.5 text-xs text-muted hover:bg-paper hover:text-ink'
        // Matches the header's other circular controls (the bell, "?", theme
        // toggle) — a labeled pill reads fine standing alone on the landing
        // page, but crowds a row of otherwise icon-only 32px buttons.
        : 'grid size-8 place-items-center rounded-full border border-line text-base text-muted transition-colors hover:border-accent hover:text-accent'
  const label = tone === 'icon' ? '📲' : '📲 install the app'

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
        aria-label="Install the app"
        title="Install the app"
        className={chip}
      >
        {label}
      </button>
    )
  }

  const how =
    mode === 'ios'
      ? ['tap the Share button in Safari', 'scroll down to “Add to Home Screen”', 'tap Add']
      : ['open the File menu in Safari', 'choose “Add to Dock”', 'click Add']

  return (
    <span className="relative inline-block">
      <button
        onClick={() => setShowHow((v) => !v)}
        aria-label="Install the app"
        title="Install the app"
        className={chip}
      >
        {label}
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
