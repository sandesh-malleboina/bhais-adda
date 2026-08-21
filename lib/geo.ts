/** Opens the Google Maps app on a phone, maps.google.com on a desktop. */
export function directionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
}

export function hasPin(p: { lat: number | null; lng: number | null }): boolean {
  return typeof p.lat === 'number' && typeof p.lng === 'number'
}

/**
 * Flatmates and neighbours would otherwise render as a single pin with everyone
 * else hidden underneath. The real coordinates never change — directions and the
 * copy-pin button stay exact — we only nudge the *icon* a few pixels so every
 * face stays clickable. Grouping is at 4 decimal places, roughly 11 metres.
 */
export function fanOutOffsets(
  items: { lat: number | null; lng: number | null }[]
): Map<number, [number, number]> {
  const groups = new Map<string, number[]>()
  items.forEach((m, i) => {
    if (m.lat == null || m.lng == null) return
    const key = `${m.lat.toFixed(4)},${m.lng.toFixed(4)}`
    const bucket = groups.get(key)
    if (bucket) bucket.push(i)
    else groups.set(key, [i])
  })

  const out = new Map<number, [number, number]>()
  for (const idxs of groups.values()) {
    if (idxs.length === 1) {
      out.set(idxs[0], [0, 0])
      continue
    }
    const radius = 20
    idxs.forEach((idx, k) => {
      const angle = (2 * Math.PI * k) / idxs.length - Math.PI / 2
      out.set(idx, [Math.round(radius * Math.cos(angle)), Math.round(radius * Math.sin(angle))])
    })
  }
  return out
}

/** URL-safe random token for invite links. 22 chars of crypto randomness. */
export function inviteToken(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  const bytes = new Uint8Array(22)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

export function prettyDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`)
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}

export function prettyTime(t: string | null): string | null {
  if (!t) return null
  const [h, m] = t.split(':').map(Number)
  const ampm = h >= 12 ? 'pm' : 'am'
  const hh = h % 12 === 0 ? 12 : h % 12
  return m ? `${hh}:${String(m).padStart(2, '0')} ${ampm}` : `${hh} ${ampm}`
}

export function todayISO(): string {
  const d = new Date()
  const off = d.getTimezoneOffset()
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10)
}

/** Great-circle distance in km between two pins. */
export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180
  const dLat = (bLat - aLat) * rad
  const dLng = (bLng - aLng) * rad
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h))
}

export function prettyKm(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`
}

/**
 * Keyless Google Maps directions embed — the legacy public endpoint, no API
 * key, no billing. Unofficial, so everywhere we render it we keep a plain
 * directions link beside it as the fallback if Google ever retires it.
 */
export function journeyEmbedUrl(venue: string, from?: { lat: number; lng: number } | null): string {
  const daddr = encodeURIComponent(venue)
  if (from) return `https://maps.google.com/maps?saddr=${from.lat},${from.lng}&daddr=${daddr}&output=embed`
  return `https://maps.google.com/maps?q=${daddr}&output=embed`
}

export function venueSearchUrl(venue: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue)}`
}

/** Only ever render member-supplied URLs that are plainly http(s) — or UPI for the pay link. */
export function isSafeLink(url: string, allowUpi = false): boolean {
  const u = url.trim()
  if (/^https?:\/\/.+/i.test(u)) return true
  if (allowUpi && /^upi:\/\/pay\?.+/i.test(u)) return true
  return false
}

/** Local YYYY-MM-DD comparison helper: is this date today or later? */
export function isTodayOrLater(iso: string): boolean {
  return iso >= todayISO()
}
