import type { ItemKind } from '@/lib/items'

/**
 * The seven glyphs, drawn rather than downloaded: about 2 KB for the set, they
 * scale to any screen and they recolour with the theme. Each takes its stroke
 * from the --k-<kind> token, so light and dark live in one place in globals.css.
 */
export function ItemIcon({ kind, size = 17 }: { kind: ItemKind; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: `var(--k-${kind})`,
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  }
  switch (kind) {
    case 'place':
      return (
        <svg {...common}>
          <path d="M12 21s7-5.7 7-11a7 7 0 1 0-14 0c0 5.3 7 11 7 11z" />
          <circle cx="12" cy="10" r="2.6" />
        </svg>
      )
    case 'ticket':
      return (
        <svg {...common}>
          <path d="M3.5 8.5A1.5 1.5 0 0 1 5 7h14a1.5 1.5 0 0 1 1.5 1.5v1.8a2.2 2.2 0 0 0 0 4.4v1.8A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5v-1.8a2.2 2.2 0 0 0 0-4.4z" />
        </svg>
      )
    case 'pay':
      return (
        <svg {...common}>
          <rect x="3" y="6" width="18" height="12" rx="2.5" />
          <circle cx="12" cy="12" r="2.6" />
        </svg>
      )
    case 'video':
      return (
        <svg {...common}>
          <rect x="2.5" y="5" width="19" height="14" rx="4" />
          <path d="M10.5 9.2l4.6 2.8-4.6 2.8z" fill={`var(--k-${kind})`} stroke="none" />
        </svg>
      )
    case 'music':
      return (
        <svg {...common}>
          <circle cx="7" cy="17.5" r="2.6" />
          <circle cx="17.5" cy="15.5" r="2.6" />
          <path d="M9.6 17.5V7l10.5-2v10.5" />
        </svg>
      )
    case 'photos':
      return (
        <svg {...common}>
          <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
          <circle cx="9" cy="10.5" r="1.8" />
          <path d="M4.5 17l4.8-4.2 4 3.3 2.6-2.2 3.6 3.1" />
        </svg>
      )
    case 'chat':
      return (
        <svg {...common}>
          <path d="M20.5 11.6c0 4.3-3.8 7.7-8.5 7.7a9.5 9.5 0 0 1-2.9-.45L4.5 20.5l1.4-4.1a7.3 7.3 0 0 1-1.9-4.8C4 7.3 7.8 3.9 12.5 3.9s8 3.4 8 7.7z" />
        </svg>
      )
  }
}

/** The rounded square behind an icon, for menu rows and viewer headers. */
export function ItemBadge({ kind, size = 30 }: { kind: ItemKind; size?: number }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, background: `var(--k-${kind}-bg)` }}
      className="grid shrink-0 place-items-center rounded-[9px]"
    >
      <ItemIcon kind={kind} size={Math.round(size * 0.57)} />
    </span>
  )
}
