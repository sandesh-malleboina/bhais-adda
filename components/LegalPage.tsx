import Link from 'next/link'
import MapCredit from './MapCredit'

/** Shared shell for the public privacy and terms pages. No auth, no data calls. */
export default function LegalPage({
  title,
  updated,
  children,
}: {
  title: string
  updated: string
  children: React.ReactNode
}) {
  return (
    <div className="mx-auto max-w-2xl px-5 py-10">
      <Link href="/signin" className="text-sm text-accent hover:underline">
        ← where to ?
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-xs text-muted">Last updated {updated}</p>
      <div className="mt-6 space-y-5 text-sm leading-relaxed">{children}</div>
      <footer className="mt-12 space-y-3 border-t border-line pt-5 text-xs text-muted">
        <div className="flex gap-4">
          <Link href="/privacy" className="hover:text-ink">Privacy</Link>
          <Link href="/terms" className="hover:text-ink">Terms</Link>
          <Link href="/signin" className="hover:text-ink">Sign in</Link>
        </div>
        {/* The maps carry no on-tile credit, so this is where it lives. */}
        <MapCredit />
      </footer>
    </div>
  )
}

export function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="pt-2 text-base font-semibold">{children}</h2>
}
