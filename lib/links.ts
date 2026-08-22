/**
 * Links on a plan.
 *
 * One list rather than a column per kind. The kind is worked out from the URL,
 * so a person pastes and moves on; they can correct it if the guess is wrong.
 * Adding an eighth kind later is an entry in this table, not a migration.
 *
 * Note what is NOT here: the venue. That stays a place *name* on the event,
 * because the journey preview builds directions from the viewer's own pin to a
 * search string — `maps.google.com/maps?saddr=<pin>&daddr=<venue>`. A pasted
 * maps URL cannot be routed to, so turning the place into a link would quietly
 * cost the inline route and the one-tap directions. A maps URL can still be
 * added here as a `place` link; it just sits alongside the name.
 */

export type LinkKind =
  | 'place'
  | 'ticket'
  | 'pay'
  | 'video'
  | 'music'
  | 'photos'
  | 'chat'
  | 'other'

export type EventLink = { kind: LinkKind; url: string }

type KindMeta = {
  kind: LinkKind
  emoji: string
  /** Shown on the chip. */
  label: string
  /** Shown in the composer's kind picker. */
  long: string
  /** Renders inside the card rather than navigating away. */
  embeds?: boolean
}

export const LINK_KINDS: KindMeta[] = [
  { kind: 'place', emoji: '📍', label: 'map', long: 'place / map link' },
  { kind: 'ticket', emoji: '🎟️', label: 'tickets', long: 'ticket link' },
  { kind: 'pay', emoji: '💸', label: 'settle up', long: 'amount split (GPay / PhonePe)', embeds: true },
  { kind: 'video', emoji: '▶️', label: 'video', long: 'YouTube (trailer, review)', embeds: true },
  { kind: 'music', emoji: '🎵', label: 'music', long: 'music playlist', embeds: true },
  { kind: 'photos', emoji: '📷', label: 'photos', long: 'photos (Drive, Google Photos)' },
  { kind: 'chat', emoji: '💬', label: 'group', long: 'WhatsApp group' },
  { kind: 'other', emoji: '🔗', label: 'link', long: 'something else' },
]

const BY_KIND = new Map(LINK_KINDS.map((k) => [k.kind, k]))

export function linkMeta(kind: LinkKind): KindMeta {
  return BY_KIND.get(kind) ?? BY_KIND.get('other')!
}

/**
 * Host-based rules, most specific first. Matching on host rather than anywhere
 * in the string matters: a YouTube URL with "spotify" in a query parameter
 * should still be a video.
 */
const RULES: { kind: LinkKind; test: (host: string, url: string) => boolean }[] = [
  { kind: 'pay', test: (_h, url) => /^upi:\/\//i.test(url) },
  { kind: 'video', test: (h) => /(^|\.)youtube\.com$|(^|\.)youtu\.be$|(^|\.)youtube-nocookie\.com$/.test(h) },
  { kind: 'music', test: (h) => /(^|\.)spotify\.com$|(^|\.)music\.apple\.com$|(^|\.)soundcloud\.com$|(^|\.)music\.youtube\.com$/.test(h) },
  { kind: 'chat', test: (h) => /(^|\.)whatsapp\.com$|(^|\.)wa\.me$/.test(h) },
  { kind: 'photos', test: (h) => /(^|\.)drive\.google\.com$|(^|\.)photos\.google\.com$|(^|\.)photos\.app\.goo\.gl$|(^|\.)icloud\.com$/.test(h) },
  { kind: 'place', test: (h, url) => /(^|\.)maps\.app\.goo\.gl$|(^|\.)maps\.google\.com$/.test(h) || /google\.[a-z.]+\/maps/.test(url) },
  { kind: 'pay', test: (h) => /(^|\.)phonepe\.com$|(^|\.)pay\.google\.com$|(^|\.)paytm\.me$|(^|\.)razorpay\.com$/.test(h) },
  { kind: 'ticket', test: (h) => /(^|\.)bookmyshow\.com$|(^|\.)district\.in$|(^|\.)zomato\.com$|(^|\.)eventbrite\.[a-z.]+$|(^|\.)ticketmaster\.[a-z.]+$|(^|\.)insider\.in$/.test(h) },
]

/** Best guess at what a pasted URL is. Falls back to 'other' rather than lying. */
export function detectKind(raw: string): LinkKind {
  const url = raw.trim()
  if (!url) return 'other'
  let host = ''
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    // Not parseable yet — someone is still typing.
    if (/^upi:\/\//i.test(url)) return 'pay'
    return 'other'
  }
  for (const rule of RULES) if (rule.test(host, url)) return rule.kind
  return 'other'
}

/** http(s) always; upi: only for the pay kind, which is the one that needs it. */
export function isUsableLink(url: string, kind: LinkKind): boolean {
  const u = url.trim()
  if (/^https?:\/\/.+/i.test(u)) return true
  return kind === 'pay' && /^upi:\/\/.+/i.test(u)
}

/** Reading rows written before this existed, or by a client that lacks the column. */
export function linksFromLegacy(row: {
  link?: string | null
  pay_link?: string | null
  photos_link?: string | null
}): EventLink[] {
  const out: EventLink[] = []
  if (row.link) out.push({ kind: detectKind(row.link), url: row.link })
  if (row.pay_link) out.push({ kind: 'pay', url: row.pay_link })
  if (row.photos_link) out.push({ kind: 'photos', url: row.photos_link })
  return out
}

/**
 * Anything unrecognised is dropped rather than trusted: this comes back from the
 * database as free-form JSON, and it is rendered as an href.
 */
export function parseLinks(value: unknown): EventLink[] {
  if (!Array.isArray(value)) return []
  const out: EventLink[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue
    const url = (entry as { url?: unknown }).url
    const kind = (entry as { kind?: unknown }).kind
    if (typeof url !== 'string') continue
    const safeKind: LinkKind = BY_KIND.has(kind as LinkKind) ? (kind as LinkKind) : detectKind(url)
    if (!isUsableLink(url, safeKind)) continue
    out.push({ kind: safeKind, url: url.trim() })
  }
  return out
}
