'use client'
import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { CommunityMember } from '@/lib/types'
import { fanOutOffsets, hasPin, isTodayOrLater } from '@/lib/geo'
import { onThemeChange, resolveTheme, type ResolvedTheme } from '@/lib/theme'

type Props = {
  members: CommunityMember[]
  center: [number, number]
  zoom: number
  meId: string
  /** Changing this re-frames the map. Pass the community id so it fits once per community. */
  fitKey: string
  focus: { userId: string; nonce: number } | null
  onSelect: (member: CommunityMember | null) => void
}

/**
 * CARTO's Positron and Dark Matter, served as plain raster tiles: no key, no
 * account, and a real dark basemap — which is why globals.css no longer fakes
 * one by inverting the OSM tiles. Attribution has to credit CARTO alongside
 * OpenStreetMap. {r} asks for @2x on retina screens.
 */
const TILES: Record<ResolvedTheme, string> = {
  light: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
  dark: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
}

const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, ' +
  '&copy; <a href="https://carto.com/attributions">CARTO</a>'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Marker HTML for L.divIcon. Everything interpolated here is member-supplied,
 * so it all goes through escapeHtml — a display name is a perfectly good place
 * to hide a <script> tag otherwise.
 */
function pinHtml(member: CommunityMember, isMe: boolean, dropIndex: number): string {
  const name = escapeHtml(member.display_name)
  const away = member.away_until && isTodayOrLater(member.away_until)
  const inner = member.avatar_url
    ? `<img src="${escapeHtml(member.avatar_url)}" alt="${name}" />`
    : `<span class="adda-pin-fallback">${escapeHtml(member.display_name.charAt(0).toUpperCase() || '?')}</span>`
  const badge = member.emoji
    ? `<span class="adda-pin-emoji">${escapeHtml(member.emoji)}</span>`
    : ''
  const drop = dropIndex >= 0 ? ` adda-drop" style="--i:${Math.min(dropIndex, 12)}` : ''
  return `<div class="adda-pin${isMe ? ' is-me' : ''}${drop}${away ? ' is-away' : ''}" title="${name}${away ? ' (away)' : ''}">${inner}${badge}</div>`
}

export default function MapCanvas({
  members,
  center,
  zoom,
  meId,
  fitKey,
  focus,
  onSelect,
}: Props) {
  const holder = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const markers = useRef(new Map<string, L.Marker>())
  const fittedFor = useRef<string | null>(null)
  // Pins drop in once per community, not on every silent roster refresh.
  const droppedFor = useRef<string | null>(null)
  // frame() is called both from the marker effect and from the resize observer,
  // so the current pin set has to be reachable from outside React's closure.
  const pinnedRef = useRef<{ lat: number; lng: number }[]>([])
  const viewRef = useRef<{ center: [number, number]; zoom: number; fitKey: string }>({
    center,
    zoom,
    fitKey,
  })
  viewRef.current = { center, zoom, fitKey }

  const frame = useRef(() => {
    const instance = map.current
    if (!instance) return
    const pins = pinnedRef.current
    const { center: c, zoom: z, fitKey: key } = viewRef.current
    if (fittedFor.current === key) return
    // If they left the map somewhere last time, go back there instead of
    // re-framing — people build muscle memory for "their" view.
    try {
      const saved = window.localStorage.getItem(`adda.mapview.${key}`)
      if (saved) {
        const v = JSON.parse(saved) as { lat: number; lng: number; z: number }
        fittedFor.current = key
        instance.setView([v.lat, v.lng], v.z, { animate: false })
        return
      }
    } catch {
      /* corrupted storage — fall through to auto-fit */
    }
    if (pins.length > 1) {
      fittedFor.current = key
      instance.fitBounds(L.latLngBounds(pins.map((p) => [p.lat, p.lng] as [number, number])), {
        padding: [60, 80],
        maxZoom: 15,
      })
    } else if (pins.length === 1) {
      fittedFor.current = key
      instance.setView([pins[0].lat, pins[0].lng], 14)
    } else {
      instance.setView(c, z)
    }
  })
  // Held so the theme effect can retarget the layer without rebuilding the map.
  const tiles = useRef<L.TileLayer | null>(null)
  // Kept in a ref so the init effect never needs to re-run when the parent re-renders.
  const select = useRef(onSelect)
  select.current = onSelect

  useEffect(() => {
    if (!holder.current || map.current) return
    const instance = L.map(holder.current, {
      center,
      zoom,
      // Our own floating controls live top-left, so zoom moves out of the way.
      zoomControl: false,
      preferCanvas: false,
    })
    L.control.zoom({ position: 'bottomright' }).addTo(instance)
    tiles.current = L.tileLayer(TILES[resolveTheme()], {
      maxZoom: 19,
      subdomains: 'abcd',
      attribution: TILE_ATTRIBUTION,
    }).addTo(instance)
    layer.current = L.layerGroup().addTo(instance)
    instance.on('click', () => select.current(null))
    instance.on('moveend', () => {
      try {
        const center = instance.getCenter()
        window.localStorage.setItem(
          `adda.mapview.${viewRef.current.fitKey}`,
          JSON.stringify({ lat: center.lat, lng: center.lng, z: instance.getZoom() })
        )
      } catch {
        /* private browsing */
      }
    })
    map.current = instance

    // Leaflet measures its container once, at construction. Inside a flex
    // layout that measurement can land before the box has its real size, and
    // the result is a map that only paints tiles for a small square. Watching
    // the element covers first paint, window resizes, and the roster sidebar
    // and mobile sheet opening and closing.
    let firstMeasure = true
    const observer = new ResizeObserver(() => {
      instance.invalidateSize()
      if (firstMeasure) {
        // The very first measurement is the one that can arrive after markers
        // have already been framed against a zero-size box. Re-frame once.
        firstMeasure = false
        fittedFor.current = null
        frame.current()
      }
    })
    observer.observe(holder.current)

    return () => {
      observer.disconnect()
      instance.remove()
      map.current = null
      layer.current = null
      markers.current.clear()
      tiles.current = null
    }
    // Intentionally once: center/zoom are only the *initial* view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Leaflet cannot read CSS, so the basemap is the one part of the theme that
  // has to be switched by hand — on the button, and on the OS flipping while
  // the choice is still auto. setUrl swaps in place: no layer teardown, no
  // flash of empty grid.
  useEffect(() => onThemeChange((theme) => tiles.current?.setUrl(TILES[theme])), [])

  // Rebuild markers whenever the roster changes.
  useEffect(() => {
    const instance = map.current
    const group = layer.current
    if (!instance || !group) return

    group.clearLayers()
    markers.current.clear()

    const pinned = members.filter(hasPin)
    const offsets = fanOutOffsets(pinned)
    const dropThem = droppedFor.current !== fitKey && pinned.length > 0
    if (dropThem) droppedFor.current = fitKey

    pinned.forEach((member, index) => {
      const [dx, dy] = offsets.get(index) ?? [0, 0]
      const marker = L.marker([member.lat as number, member.lng as number], {
        icon: L.divIcon({
          className: '',
          html: pinHtml(member, member.user_id === meId, dropThem ? index : -1),
          iconSize: [44, 44],
          // Shifting the anchor moves the icon only; the latlng stays exact.
          iconAnchor: [22 - dx, 22 - dy],
        }),
        riseOnHover: true,
        keyboard: false,
      })
      marker.on('click', (event) => {
        L.DomEvent.stopPropagation(event)
        select.current(member)
      })
      marker.addTo(group)
      markers.current.set(member.user_id, marker)
    })

    // Frame once per community, and only latch once there is something to
    // frame — the first render happens while members are still loading.
    pinnedRef.current = pinned.map((m) => ({ lat: m.lat as number, lng: m.lng as number }))
    frame.current()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members, meId, fitKey])

  // Flying to a member selected from the list. The nonce makes picking the same
  // person twice fly again rather than sit there doing nothing.
  useEffect(() => {
    if (!focus || !map.current) return
    const marker = markers.current.get(focus.userId)
    if (marker) {
      map.current.flyTo(marker.getLatLng(), Math.max(map.current.getZoom(), 14), { duration: 0.6 })
    }
  }, [focus])

  return <div ref={holder} className="size-full" />
}
