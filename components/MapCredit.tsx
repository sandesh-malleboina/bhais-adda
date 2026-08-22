import type { ReactNode } from 'react'

/**
 * Map data credit.
 *
 * The on-map attribution control is switched off, so this is where the credit
 * actually lives. It is not decoration: OpenStreetMap's data is ODbL, which
 * requires attribution, and CARTO asks for the same for its tiles. Neither
 * demands a specific pixel — but both need it somewhere a person can reach, so
 * it goes in the footer of every public page and on /privacy rather than being
 * dropped.
 */
export default function MapCredit({ className = '' }: { className?: string }): ReactNode {
  return (
    <span className={className}>
      Map data ©{' '}
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer noopener"
        className="underline decoration-line hover:text-ink"
      >
        OpenStreetMap
      </a>{' '}
      contributors, tiles ©{' '}
      <a
        href="https://carto.com/attributions"
        target="_blank"
        rel="noreferrer noopener"
        className="underline decoration-line hover:text-ink"
      >
        CARTO
      </a>
    </span>
  )
}
