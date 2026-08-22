'use client'

/**
 * A date or time input that always shows its icon.
 *
 * The platform cannot be relied on for this. Chrome and Edge draw
 * ::-webkit-calendar-picker-indicator; WebKit on iOS draws nothing at all, so
 * the field arrives as a bare value with no hint that tapping it opens a picker
 * — which is exactly how it looked on a phone while being fine on the desktop.
 *
 * So we draw the icon ourselves and hide the native one (see globals.css). The
 * icon is pointer-events-none and sits exactly over where the invisible native
 * indicator still is, so a tap there opens the picker on the browsers that have
 * one, and lands on the field itself — which also opens the picker — on the
 * browsers that don't.
 */
export default function DateTimeField({
  type,
  value,
  onChange,
  ariaLabel,
  className = '',
}: {
  type: 'date' | 'time'
  value: string
  onChange: (next: string) => void
  ariaLabel: string
  className?: string
}) {
  return (
    <span className={`relative inline-flex items-center ${className}`}>
      <input
        type={type}
        value={value}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-line bg-paper py-2 pl-3 pr-9 text-sm outline-none focus:border-accent"
      />
      <span aria-hidden className="pointer-events-none absolute right-2.5 text-muted">
        {type === 'date' ? <CalendarIcon /> : <ClockIcon />}
      </span>
    </span>
  )
}

function CalendarIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 9.5h17M8 3.5v3M16 3.5v3" />
    </svg>
  )
}

function ClockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  )
}
