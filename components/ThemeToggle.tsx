'use client'
import { useEffect, useRef, useState } from 'react'
import { applyChoice, readChoice, resolveTheme, type ThemeChoice } from '@/lib/theme'

const OPTIONS: { key: ThemeChoice; label: string }[] = [
  { key: 'auto', label: 'auto' },
  { key: 'light', label: 'light' },
  { key: 'dark', label: 'dark' },
]

/** Stroke icons rather than emoji, so they take currentColor and stay crisp. */
function Glyph({ of, size = 17 }: { of: ThemeChoice; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    'aria-hidden': true,
  }
  if (of === 'dark') {
    return (
      <svg {...common}>
        <path d="M20.2 14.4A8.6 8.6 0 0 1 9.6 3.8a8.6 8.6 0 1 0 10.6 10.6z" />
      </svg>
    )
  }
  if (of === 'light') {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="4.2" />
        <path d="M12 2.6v2.4M12 19v2.4M2.6 12h2.4M19 12h2.4M5.4 5.4l1.7 1.7M16.9 16.9l1.7 1.7M18.6 5.4l-1.7 1.7M7.1 16.9l-1.7 1.7" />
      </svg>
    )
  }
  // auto — half-filled, the usual "follow the system" mark
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5 A8.5 8.5 0 0 0 12 20.5 Z" fill="currentColor" stroke="none" />
    </svg>
  )
}

export default function ThemeToggle() {
  // Starts at 'auto' on both server and client so hydration matches; the real
  // choice arrives in the effect below. The inline script in the layout has
  // already painted the right colours by then, so nothing flashes.
  const [choice, setChoice] = useState<ThemeChoice>('auto')
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => setChoice(readChoice()), [])

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  function pick(next: ThemeChoice) {
    setChoice(next)
    applyChoice(next)
    setOpen(false)
  }

  return (
    <div ref={box} className="relative shrink-0">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={`Theme: ${choice}`}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`grid h-8 w-8 place-items-center rounded-full transition-colors ${
          open ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-paper hover:text-ink'
        }`}
      >
        <Glyph of={choice} size={18} />
      </button>

      {open ? (
        <div
          role="menu"
          className="animate-rise absolute right-0 top-10 z-[700] w-42 rounded-card border border-line bg-surface p-1.5 shadow-lg"
        >
          {OPTIONS.map((o) => {
            const active = o.key === choice
            return (
              <button
                key={o.key}
                role="menuitemradio"
                aria-checked={active}
                onClick={() => pick(o.key)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                  active ? 'bg-accent-soft font-medium text-accent' : 'text-ink hover:bg-paper'
                }`}
              >
                <span className={active ? 'text-accent' : 'text-muted'}>
                  <Glyph of={o.key} />
                </span>
                <span className="flex-1 text-left">{o.label}</span>
                {active ? <span aria-hidden className="text-[11px]">✓</span> : null}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
