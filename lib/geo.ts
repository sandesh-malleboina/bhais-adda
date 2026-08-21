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

/** "today" / "tomorrow" / "in 5 days" / "3 days ago" — nobody does date math. */
export function relativeDay(iso: string): string {
  const today = todayISO()
  const diff = Math.round(
    (new Date(`${iso}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86400000
  )
  if (diff === 0) return 'today'
  if (diff === 1) return 'tomorrow'
  if (diff === -1) return 'yesterday'
  if (diff > 1) return `in ${diff} days`
  return `${-diff} days ago`
}

/** Is this date the coming Friday, Saturday or Sunday (within the next 7 days)? */
export function isThisWeekend(iso: string): boolean {
  const today = todayISO()
  const diff = Math.round(
    (new Date(`${iso}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86400000
  )
  if (diff < 0 || diff > 7) return false
  const day = new Date(`${iso}T00:00:00`).getDay()
  return day === 5 || day === 6 || day === 0
}

/** Extracts a YouTube video id from watch/shorts/short-link URLs, else null. */
export function youtubeId(url: string): string | null {
  const m = url.match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/
  )
  return m ? m[1] : null
}

export function youtubeEmbedUrl(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${id}`
}

/**
 * Builds a downloadable calendar entry for a plan, entirely in the browser.
 * Floating local time on purpose: "9:40 pm" means 9:40 wherever the phone is.
 */
export function icsFor(event: {
  id: string
  title: string
  description: string
  starts_on: string
  starts_at: string | null
  venue: string | null
}): string {
  const date = event.starts_on.replace(/-/g, '')
  const esc = (t: string) => t.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
  let when: string
  if (event.starts_at) {
    const [h, m] = event.starts_at.split(':')
    when = `DTSTART:${date}T${h}${m}00`
  } else {
    when = `DTSTART;VALUE=DATE:${date}`
  }
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//where to//EN',
    'BEGIN:VEVENT',
    `UID:${event.id}@whereto`,
    when,
    `SUMMARY:${esc(event.title)}`,
    event.venue ? `LOCATION:${esc(event.venue)}` : '',
    event.description ? `DESCRIPTION:${esc(event.description)}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean).join('\r\n')
}

export function downloadIcs(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

/** Spotify track/album/playlist link → embed info, else null. */
export function spotifyEmbed(url: string): { src: string; tall: boolean } | null {
  const m = url.match(
    /open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]+)/
  )
  if (!m) return null
  return {
    src: `https://open.spotify.com/embed/${m[1]}/${m[2]}`,
    tall: m[1] !== 'track' && m[1] !== 'episode',
  }
}

/** Every http(s) URL in a blob of text, in order. */
export function urlsIn(text: string): string[] {
  return text.match(/https?:\/\/[^\s<>"')]+/gi) ?? []
}

/**
 * The URL a card should embed. People paste links into whichever box is in
 * front of them, so the dedicated link field is checked first and the
 * description second — either way the player shows up.
 */
export function pickMediaUrl(link: string | null, description: string): string | null {
  const candidates = [...(link ? [link] : []), ...urlsIn(description ?? '')]
  return candidates.find((u) => isSafeLink(u) && (youtubeId(u) || spotifyEmbed(u))) ?? null
}

/**
 * Splits text so URLs can be rendered as real anchors while everything else
 * stays plain text. Returned as data, never HTML — the caller builds the
 * elements, so a pasted `<script>` is still just characters on screen.
 */
export function linkifyParts(text: string): { text: string; href: string | null }[] {
  const parts: { text: string; href: string | null }[] = []
  const re = /https?:\/\/[^\s<>"')]+/gi
  let last = 0
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0
    if (at > last) parts.push({ text: text.slice(last, at), href: null })
    parts.push({ text: m[0], href: isSafeLink(m[0]) ? m[0] : null })
    last = at + m[0].length
  }
  if (last < text.length) parts.push({ text: text.slice(last), href: null })
  return parts
}
