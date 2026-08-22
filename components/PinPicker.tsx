'use client'
import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { onThemeChange, resolveTheme } from '@/lib/theme'
import { TILES, TILE_OPTIONS } from '@/lib/tiles'

type Hit = { display_name: string; lat: string; lon: string }

/** "Indiranagar, Bengaluru" out of Nominatim's very long display_name. */
function shortLabel(displayName: string): string {
  const parts = displayName.split(',').map((p) => p.trim())
  const city = parts.find((p) => /bengaluru|bangalore/i.test(p))
  const head = parts[0]
  if (city && city !== head) return `${head}, ${city}`
  return parts.slice(0, 2).join(', ')
}

export default function PinPicker({
  lat,
  lng,
  fallbackCenter,
  onChange,
  onZoomChange,
}: {
  lat: number | null
  lng: number | null
  fallbackCenter: [number, number]
  onChange: (lat: number, lng: number, suggestedLabel?: string) => void
  /** Fires with the map's zoom whenever it settles — used to store a community's opening zoom. */
  onZoomChange?: (zoom: number) => void
}) {
  const holder = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const marker = useRef<L.Marker | null>(null)
  const tiles = useRef<L.TileLayer | null>(null)
  const emit = useRef(onChange)
  emit.current = onChange
  const emitZoom = useRef(onZoomChange)
  emitZoom.current = onZoomChange

  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<Hit[]>([])
  const [searching, setSearching] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    if (!holder.current || map.current) return
    const start: [number, number] = lat != null && lng != null ? [lat, lng] : fallbackCenter
    // Default position is top-left, which on a scrolling form puts the +/- box
    // right under the sticky header and looks like it has escaped the map.
    // Bottom-right matches the main map and stays clear of everything.
    const instance = L.map(holder.current, {
      center: start,
      zoom: lat != null ? 15 : 11,
      zoomControl: false,
      attributionControl: false,
    })
    L.control.zoom({ position: 'bottomright' }).addTo(instance)
    tiles.current = L.tileLayer(TILES[resolveTheme()], TILE_OPTIONS).addTo(instance)

    const pin = L.marker(start, {
      draggable: true,
      icon: L.divIcon({
        className: '',
        html: '<div class="adda-pin is-me"><span class="adda-pin-fallback">📍</span></div>',
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      }),
    }).addTo(instance)

    pin.on('dragend', () => {
      const { lat: a, lng: b } = pin.getLatLng()
      emit.current(Number(a.toFixed(6)), Number(b.toFixed(6)))
    })
    instance.on('click', (event) => {
      pin.setLatLng(event.latlng)
      emit.current(Number(event.latlng.lat.toFixed(6)), Number(event.latlng.lng.toFixed(6)))
    })

    instance.on('zoomend moveend', () => emitZoom.current?.(instance.getZoom()))
    map.current = instance
    marker.current = pin

    // Same container-measurement fix as MapCanvas — this one sits inside a
    // form that grows as fields appear.
    const observer = new ResizeObserver(() => instance.invalidateSize())
    observer.observe(holder.current)

    // Leaflet cannot read CSS, so the basemap is swapped by hand — same hook the
    // main map uses.
    const stopWatchingTheme = onThemeChange((theme) => tiles.current?.setUrl(TILES[theme]))

    return () => {
      stopWatchingTheme()
      observer.disconnect()
      instance.remove()
      map.current = null
      marker.current = null
      tiles.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Nominatim asks for no more than one request a second, hence the debounce.
  useEffect(() => {
    const q = query.trim()
    if (q.length < 3) {
      setHits([])
      return
    }
    const timer = setTimeout(async () => {
      setSearching(true)
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(q)}`,
          { headers: { Accept: 'application/json' } }
        )
        setHits(res.ok ? ((await res.json()) as Hit[]) : [])
      } catch {
        setHits([])
      } finally {
        setSearching(false)
      }
    }, 700)
    return () => clearTimeout(timer)
  }, [query])

  function moveTo(nextLat: number, nextLng: number, label?: string) {
    marker.current?.setLatLng([nextLat, nextLng])
    map.current?.setView([nextLat, nextLng], 16)
    emit.current(Number(nextLat.toFixed(6)), Number(nextLng.toFixed(6)), label)
    setHits([])
    setQuery('')
  }

  function locateMe() {
    if (!navigator.geolocation) {
      setNote('Your browser will not share a location.')
      return
    }
    setNote('Asking your browser…')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setNote(null)
        moveTo(pos.coords.latitude, pos.coords.longitude)
      },
      () => setNote('Location permission denied — drag the pin instead.'),
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <div className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search an area, e.g. Indiranagar Bengaluru"
            className="flex-1 rounded-full border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
          />
          <button
            type="button"
            onClick={locateMe}
            className="shrink-0 rounded-full border border-line bg-surface px-3 py-2 text-sm hover:bg-paper"
          >
            Use my location
          </button>
        </div>
        {hits.length > 0 ? (
          <ul className="absolute z-[700] mt-1 w-full overflow-hidden rounded-card border border-line bg-surface shadow-lg">
            {hits.map((hit) => (
              <li key={`${hit.lat},${hit.lon}`}>
                <button
                  type="button"
                  onClick={() => moveTo(Number(hit.lat), Number(hit.lon), shortLabel(hit.display_name))}
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-paper"
                >
                  {hit.display_name}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div ref={holder} className="h-64 overflow-hidden rounded-card border border-line" />

      <p className="text-xs text-muted">
        {searching ? 'Searching…' : null}
        {note ?? null}
        {!searching && !note
          ? lat != null && lng != null
            ? `Pin at ${lat.toFixed(5)}, ${lng.toFixed(5)} — drag it or tap the map to adjust.`
            : 'Tap the map to drop your pin.'
          : null}
      </p>
      <p className="rounded-lg bg-accent-soft px-3 py-2 text-xs text-accent">
        Everyone in your community sees this pin exactly where you put it. Put it on your gate, not
        your bedroom, if that feels better.
      </p>
    </div>
  )
}
