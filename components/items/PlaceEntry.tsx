'use client'
import dynamic from 'next/dynamic'
import { useState } from 'react'
import Overlay from '../Overlay'
import { ItemBadge } from './ItemIcon'
import { Spinner } from '../Spinner'

/**
 * The place sheet. Reuses PinPicker — the same search box, "use my location" and
 * draggable pin the profile screen uses, so there is one map-picking interaction
 * in the app rather than two.
 *
 * A place is stored as coordinates plus an editable name. That is why it is not
 * simply a maps link: the journey is drawn from the viewer's own pin to exact
 * coordinates, which a pasted URL cannot be routed to.
 */
const PinPicker = dynamic(() => import('../PinPicker'), {
  ssr: false,
  loading: () => (
    <div className="grid h-64 place-items-center rounded-card border border-line bg-paper">
      <Spinner />
    </div>
  ),
})

export default function PlaceEntry({
  fallbackCenter,
  onAdd,
  onClose,
}: {
  fallbackCenter: [number, number]
  onAdd: (place: { lat: number; lng: number; label: string }) => void
  onClose: () => void
}) {
  const [lat, setLat] = useState<number | null>(null)
  const [lng, setLng] = useState<number | null>(null)
  const [label, setLabel] = useState('')

  const ready = lat !== null && lng !== null

  return (
    <Overlay onClose={onClose} width="sm:max-w-lg">
      <div className="flex items-center gap-2.5 px-4 pb-2 pt-3">
        <ItemBadge kind="place" />
        <h2 className="flex-1 font-semibold">where is it?</h2>
        <button onClick={onClose} aria-label="Close" className="rounded-full px-2 py-1 text-muted hover:bg-paper">
          ✕
        </button>
      </div>

      <div className="px-4">
        <PinPicker
          lat={lat}
          lng={lng}
          fallbackCenter={fallbackCenter}
          onChange={(a, b, suggested) => {
            setLat(a)
            setLng(b)
            // Searching gives us a name for free; dragging does not, so only
            // fill it in when we have one and the person has not typed their own.
            if (suggested && !label) setLabel(suggested)
          }}
        />

        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="name this place"
          aria-label="Place name"
          className="mt-2 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-sm outline-none focus:border-accent"
        />
        <p className="mt-2 text-xs leading-relaxed text-muted">
          The name is yours to edit — the pin is what gets people there.
        </p>
      </div>

      <div className="flex items-center gap-3 p-4">
        <span className="flex-1" />
        <button onClick={onClose} className="text-sm text-muted hover:text-ink">nvm</button>
        <button
          onClick={() => ready && onAdd({ lat: lat as number, lng: lng as number, label: label.trim() })}
          disabled={!ready}
          className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-45"
        >
          add the place
        </button>
      </div>
    </Overlay>
  )
}
