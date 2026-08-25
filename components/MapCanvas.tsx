'use client'
import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { CommunityMember } from '@/lib/types'
import { fanOutOffsets, hasPin, isTodayOrLater } from '@/lib/geo'
import { onThemeChange, resolveTheme } from '@/lib/theme'
import { TILES, TILE_OPTIONS } from '@/lib/tiles'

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
/**
 * Communities whose pins have already performed their entrance, for the life of
 * the tab. This deliberately lives outside the component: it used to be a ref,
 * which is reset every time MapCanvas remounts — and it remounts more often
 * than you would think, notably for a super admin, whose community list is
 * rebuilt from two queries so `selected` arrives as a fresh object. Each
 * remount restarted the cascade, and a restart part-way through reads as pins
 * appearing all at once.
 */
const alreadyDropped = new Set<string>()

function pinHtml(
  member: CommunityMember,
  isMe: boolean,
  dropIndex: number,
  stagger: number
): string {
  const name = escapeHtml(member.display_name)
  const away = Boolean(member.away_until && isTodayOrLater(member.away_until))
  const inner = member.avatar_url
    ? `<img src="${escapeHtml(member.avatar_url)}" alt="${name}" />`
    : `<span class="adda-pin-fallback">${escapeHtml(member.display_name.charAt(0).toUpperCase() || '?')}</span>`
  const badge = member.emoji
    ? `<span class="adda-pin-emoji">${escapeHtml(member.emoji)}</span>`
    : ''
  const crown = member.role === 'leader' ? `<span class="adda-pin-crown">👑</span>` : ''

  // Built as separate lists rather than by concatenating fragments of markup.
  // The previous version opened `style="` inside the class fragment and let the
  // caller close it, so anything appended afterwards landed inside the style
  // attribute — which silently swallowed `is-away` and left away pins
  // undimmed and unanimated. Keeping class and style apart makes that
  // impossible.
  const classes = ['adda-pin']
  if (isMe) classes.push('is-me')
  if (away) classes.push('is-away')
  if (dropIndex >= 0) classes.push('adda-drop')

  const style = dropIndex >= 0 ? ` style="--i:${dropIndex};--step:${stagger}ms"` : ''
  const title = `${name}${away ? ' (MIA)' : ''}`

  return `<div class="${classes.join(' ')}"${style} title="${title}">${inner}${badge}${crown}</div>`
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
  // What each marker's icon last rendered as (html + anchor), so a refetch
  // that changes nothing about a person skips setIcon entirely — Leaflet's
  // setIcon always swaps the icon's DOM node internally, even when called
  // with equivalent content, so "only call it for markers that actually
  // changed" is the difference between zero DOM churn and a full icon-node
  // replacement for every single pin on every refetch.
  const iconSignature = useRef(new Map<string, string>())
  const fittedFor = useRef<string | null>(null)
  const dropTimer = useRef<number | null>(null)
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
  // A marker's click handler is attached once, when the marker is first
  // created — reconciling markers on every refetch means most markers live
  // across many renders without their listener ever being touched again. If
  // that listener closed over this render's `members`, a marker created three
  // refetches ago would open a card frozen at whatever status/emoji/pin the
  // person had back then. Reading through a ref keeps every click current.
  const membersRef = useRef(members)
  membersRef.current = members

  useEffect(() => {
    if (!holder.current || map.current) return
    const instance = L.map(holder.current, {
      center,
      zoom,
      // Our own floating controls live top-left, so zoom moves out of the way.
      zoomControl: false,
      preferCanvas: false,
      // The credit is off the map itself and lives in the footer and on
      // /privacy instead. OpenStreetMap's licence and CARTO's terms both want
      // attribution, not attribution in one specific pixel — so it has to stay
      // somewhere a person can actually reach, which is why it is linked from
      // every page rather than simply deleted.
      attributionControl: false,
    })
    L.control.zoom({ position: 'bottomright' }).addTo(instance)
    tiles.current = L.tileLayer(TILES[resolveTheme()], TILE_OPTIONS).addTo(instance)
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
      if (dropTimer.current) window.clearTimeout(dropTimer.current)
      instance.remove()
      map.current = null
      layer.current = null
      markers.current.clear()
      iconSignature.current.clear()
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

  // Reconcile markers whenever the roster changes — update or add or remove,
  // never tear the whole layer down and rebuild it. That used to be exactly
  // what happened here on every single refetch (clearLayers() then recreate
  // every marker from scratch), and useRefetchOnFocus re-fetches members on
  // every focus/visibility change — which includes switching back to this
  // page from another one in the app, or back to the browser/PWA from another
  // app on a phone. Nearly every refetch returns the same people in the same
  // places, so that was a full wipe-and-redraw of the whole map for no actual
  // change — fine on a desktop GPU, a visible flash/flicker on a phone. It
  // read as "the pins don't drop smoothly after switching pages" because
  // there was no drop at all, just every pin vanishing and reappearing at
  // once, with no animation the second time (see alreadyDropped below).
  useEffect(() => {
    const instance = map.current
    const group = layer.current
    if (!instance || !group) return

    const pinned = members.filter(hasPin)
    const offsets = fanOutOffsets(pinned)
    const pinnedIds = new Set(pinned.map((m) => m.user_id))

    // Gone: left the community, or cleared their pin.
    for (const [id, marker] of markers.current) {
      if (!pinnedIds.has(id)) {
        group.removeLayer(marker)
        markers.current.delete(id)
        iconSignature.current.delete(id)
      }
    }

    // The full staggered cascade plays once per community, the first time it
    // has anyone to show — same rule as before, just no longer reset by a
    // rebuild that wasn't actually a first appearance.
    const isFirstBuild = markers.current.size === 0 && !alreadyDropped.has(fitKey)
    const dropAll = isFirstBuild && pinned.length > 0
    if (dropAll) alreadyDropped.add(fitKey)
    // Keep the whole cascade inside roughly 900ms: generous gaps for a small
    // group, tighter ones for a crowd, never so tight it stops reading as a
    // cascade.
    const stagger = Math.max(18, Math.min(70, Math.round(900 / Math.max(pinned.length, 1))))
    let anyAnimated = dropAll

    pinned.forEach((member, index) => {
      const [dx, dy] = offsets.get(index) ?? [0, 0]
      const latlng: L.LatLngExpression = [member.lat as number, member.lng as number]
      const existing = markers.current.get(member.user_id)
      // A pin appearing after the community's first build is genuinely new —
      // someone just dropped a pin or just joined — so it still gets a single
      // drop of its own, just not staggered against a roster it isn't part of.
      const isNewAfterFirstBuild = !existing && !dropAll
      if (isNewAfterFirstBuild) anyAnimated = true
      const dropIndex = dropAll ? index : isNewAfterFirstBuild ? 0 : -1
      const html = pinHtml(member, member.user_id === meId, dropIndex, stagger)
      // The anchor shift is layout, not markup, so it isn't in `html` — has
      // to join the signature separately or a pin sliding to a new fan-out
      // slot around a growing cluster wouldn't be noticed.
      const signature = `${html}|${dx},${dy}`

      if (existing) {
        existing.setLatLng(latlng)
        if (iconSignature.current.get(member.user_id) !== signature) {
          existing.setIcon(
            L.divIcon({ className: '', html, iconSize: [44, 44], iconAnchor: [22 - dx, 22 - dy] })
          )
          iconSignature.current.set(member.user_id, signature)
        }
      } else {
        const marker = L.marker(latlng, {
          icon: L.divIcon({ className: '', html, iconSize: [44, 44], iconAnchor: [22 - dx, 22 - dy] }),
          riseOnHover: true,
          keyboard: false,
        })
        // Looks up the current roster on every click rather than closing over
        // this render's `member` — a marker that outlives one refetch would
        // otherwise keep opening a card with whatever status/emoji/pin the
        // person had the moment their marker was first created.
        marker.on('click', (event) => {
          L.DomEvent.stopPropagation(event)
          const current = membersRef.current.find((m) => m.user_id === member.user_id) ?? member
          select.current(current)
        })
        marker.addTo(group)
        markers.current.set(member.user_id, marker)
        iconSignature.current.set(member.user_id, signature)
      }
    })

    // Safety net. The entrance uses backwards fill, which holds a pin at the
    // from-keyframe (opacity 0) until its animation actually starts — and an
    // animation does not advance at all while the tab is backgrounded or
    // heavily throttled. Measured exactly that: playState "running",
    // currentTime frozen at 0, pins invisible. So once the cascade has had its
    // time, drop the class outright; the base state is a fully visible pin, so
    // the worst case becomes a missing animation rather than a missing person.
    if (anyAnimated) {
      const total = (dropAll ? pinned.length * stagger : 0) + 500
      const holderEl = holder.current
      const settle = window.setTimeout(() => {
        holderEl?.querySelectorAll('.adda-drop').forEach((el) => el.classList.remove('adda-drop'))
      }, total + 400)
      dropTimer.current = settle
    }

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
