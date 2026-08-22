'use client'
import { useEffect } from 'react'

/**
 * The one overlay every attached-item surface uses: a bottom sheet on a phone, a
 * centred dialog from 640px up — the same breakpoint and the same two shapes the
 * invite modal already uses, so this is not a new pattern in the app.
 *
 * Escape and a click on the backdrop always close it. Nothing here traps you.
 */
export default function Overlay({
  onClose,
  width = 'max-w-md',
  children,
}: {
  onClose: () => void
  /** Tailwind max-width for the desktop dialog. */
  width?: string
  children: React.ReactNode
}) {
  useEffect(() => {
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

  return (
    <div
      // Above the header (600), the map overlays (500) and the invite modal (900).
      className="fixed inset-0 z-[950] grid place-items-end bg-ink/60 p-0 sm:place-items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className={`animate-sheet max-h-[88dvh] w-full ${width} overflow-y-auto rounded-t-2xl border border-line bg-surface shadow-lg sm:rounded-card`}
      >
        {/* The grab handle is a phone affordance; it would be noise on a dialog. */}
        <div aria-hidden className="mx-auto mt-2 h-1 w-9 rounded-full bg-line sm:hidden" />
        {children}
      </div>
    </div>
  )
}
