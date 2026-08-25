'use client'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import InstallApp from '../InstallApp'
import type { useInstallable } from '@/lib/installable'
import { supabase } from '@/lib/supabase/browser'
import { CARDS } from './cards'

const SWIPE_THRESHOLD = 64

/**
 * The first-login card deck. Full-screen, everything behind it dimmed — not
 * a sheet, not a dialog, the one overlay in this app that means "stop and
 * read this." Tap "next" or swipe the card left to advance; there is no skip
 * on first run, because the whole point is that every card gets seen once.
 *
 * Shown two ways, distinguished only by `dismissible`:
 *  - First login (`AppShell`, `dismissible=false`): no close button, no
 *    backdrop click, no Escape. Reaching the last card's "let's go" is the
 *    only way out, and that write (`onboarded_at`) is what makes sure this
 *    never shows again on its own.
 *  - Replayed from the header's `?` button (`dismissible=true`): same eleven
 *    cards, but it's a refresher, not a gate — it closes like every other
 *    overlay in the app, and finishing it doesn't touch the database again.
 */
export default function OnboardingDeck({
  userId,
  dismissible,
  onClose,
  installable,
}: {
  userId: string
  dismissible: boolean
  onClose: () => void
  /** AppShell's single shared useInstallable() instance — see InstallApp.tsx
   *  for why this can't just be called again in here. */
  installable: ReturnType<typeof useInstallable>
}) {
  const [mounted, setMounted] = useState(false)
  const [index, setIndex] = useState(0)
  const [finishing, setFinishing] = useState(false)
  const dragStart = useRef<number | null>(null)
  const [dragX, setDragX] = useState(0)
  const installMode = installable.mode

  useEffect(() => {
    setMounted(true)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

  useEffect(() => {
    if (!dismissible) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [dismissible, onClose])

  const isLast = index === CARDS.length - 1

  async function finish() {
    if (finishing) return
    setFinishing(true)
    // A replay (dismissible) already has onboarded_at set — nothing to write,
    // just close. First run is the one case that persists anything here.
    if (!dismissible) {
      await supabase.from('profiles').update({ onboarded_at: new Date().toISOString() }).eq('id', userId)
    }
    onClose()
  }

  function advance() {
    if (isLast) {
      void finish()
      return
    }
    setIndex((i) => i + 1)
  }

  function back() {
    setIndex((i) => Math.max(0, i - 1))
  }

  function onPointerDown(e: React.PointerEvent) {
    dragStart.current = e.clientX
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: React.PointerEvent) {
    if (dragStart.current === null) return
    setDragX(e.clientX - dragStart.current)
  }

  function onPointerUp() {
    if (dragStart.current === null) return
    const dx = dragX
    dragStart.current = null
    setDragX(0)
    if (dx <= -SWIPE_THRESHOLD) advance()
    else if (dx >= SWIPE_THRESHOLD) back()
  }

  if (!mounted) return null

  const card = CARDS[index]

  return createPortal(
    <div
      className="fixed inset-0 z-[980] flex items-center justify-center bg-scrim p-5 backdrop-blur-[2px]"
      onClick={dismissible ? onClose : undefined}
    >
      <div
        key={index}
        role="dialog"
        aria-modal="true"
        aria-label={`onboarding, card ${index + 1} of ${CARDS.length}`}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="animate-card-in w-full max-w-sm touch-pan-y select-none rounded-[20px] border border-line bg-surface p-6 shadow-[0_24px_60px_rgba(0,0,0,0.45)] pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
        style={{
          transform: dragX ? `translateX(${dragX}px)` : undefined,
          opacity: dragX ? Math.max(0.4, 1 - Math.abs(dragX) / 300) : undefined,
        }}
      >
        {dismissible ? (
          <button
            onClick={onClose}
            aria-label="Close"
            className="float-right -mr-1.5 -mt-1.5 rounded-full px-2 py-1 text-muted hover:bg-paper"
          >
            ✕
          </button>
        ) : null}

        <p className="mb-3.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
          {index + 1} of {CARDS.length}
        </p>

        <div className="mb-4.5">{card.visual}</div>

        <h2 className="mb-2 text-xl font-bold tracking-tight">{card.title}</h2>
        <p className="mb-5 text-sm leading-relaxed">{card.body}</p>

        <div className="flex items-center justify-between">
          <div className="flex gap-1.5" aria-hidden>
            {CARDS.map((_, i) => (
              <span
                key={i}
                className="h-1.5 rounded-full transition-all"
                style={
                  isLast
                    ? { width: i === CARDS.length - 1 ? 16 : 6, background: 'var(--color-accent)', opacity: i === CARDS.length - 1 ? 1 : 0.35 }
                    : { width: i === index ? 16 : 6, background: i === index ? 'var(--color-accent)' : 'var(--color-line)' }
                }
              />
            ))}
          </div>
          {isLast && installMode !== 'hidden' ? (
            <div className="flex items-center gap-3">
              <button
                onClick={() => void finish()}
                disabled={finishing}
                className="text-sm text-muted hover:text-ink disabled:opacity-60"
              >
                skip for now
              </button>
              {/* Doesn't close the deck on its own — installing pops a native
                  prompt (Chromium) or a "here's how" popover (iOS/Safari),
                  and closing out from under either would be worse than
                  leaving "skip for now" right there to finish once they're
                  done with it. */}
              <InstallApp tone="light" installable={installable} />
            </div>
          ) : (
            <button
              onClick={advance}
              disabled={finishing}
              className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              {isLast ? "let's go" : 'next'}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
