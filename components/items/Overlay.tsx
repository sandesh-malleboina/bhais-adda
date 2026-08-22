'use client'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

/**
 * The one overlay every attached-item surface uses: a bottom sheet on a phone, a
 * centred dialog from 640px up — the same breakpoint and the same two shapes the
 * invite modal already uses, so this is not a new pattern in the app.
 *
 * Escape and a click on the backdrop always close it. Nothing here traps you.
 *
 * It renders into document.body rather than where it is written, and that is not
 * tidiness. `position: fixed` is positioned against the nearest ancestor holding a
 * transform, filter or containment — and a plan card carries a settled transform
 * from its entrance animation. Written in place, this sheet was fixed to the *card*:
 * the backdrop dimmed one card instead of the page, and the dialog centred itself
 * inside a 640px box. A portal puts it out of reach of anything an ancestor does.
 */
export default function Overlay({
  onClose,
  width = 'sm:max-w-md',
  children,
}: {
  onClose: () => void
  /** Desktop-only max width. Left off below 640px, where a sheet is full-bleed. */
  width?: string
  children: React.ReactNode
}) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    // The page behind must not scroll while a sheet is over it.
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [onClose])

  if (!mounted) return null

  return createPortal(
    <div
      // Above the header (600), the map overlays (500) and the invite modal (900).
      className="fixed inset-0 z-[950] flex items-end justify-center bg-scrim backdrop-blur-[2px] sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className={`animate-sheet max-h-[92dvh] w-full overflow-y-auto overscroll-contain [scrollbar-gutter:stable] rounded-t-2xl border border-line bg-surface pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_24px_60px_rgba(0,0,0,0.45)] sm:max-h-[86dvh] sm:rounded-card sm:pb-0 ${width}`}
      >
        {/* scrollbar-gutter is load-bearing, not polish: without it the dialog's width
            changes the moment its content starts scrolling, and an embedded player
            that re-lays-out on a width change is how the Spotify frame ended up with
            a slab of empty space under it. Reserve the gutter, the width never moves. */}
        {/* The grab handle is a phone affordance; it would be noise on a dialog. */}
        <div aria-hidden className="mx-auto mt-2 h-1 w-9 rounded-full bg-line sm:hidden" />
        {children}
      </div>
    </div>,
    document.body
  )
}
