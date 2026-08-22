/**
 * Things attached to a plan: a place, tickets, a bill split, a video, a
 * playlist, photos, a group chat.
 *
 * One list rather than a column per kind, so the next kind anyone wants is an
 * entry in ITEM_KINDS instead of a migration and five places to plumb it
 * through. Everything about a kind — its icon, its hint, whether it plays inline
 * or hands you off — is declared here once.
 */

export type ItemKind = 'place' | 'ticket' | 'pay' | 'video' | 'music' | 'photos' | 'chat'

export type PlanItem = {
  /** Stable id so React keys and removal do not depend on array position. */
  id: string
  kind: ItemKind
  /** Link kinds. */
  url?: string
  /** Place: the pin. `label` alone (no coordinates) is a plan from before this existed. */
  lat?: number
  lng?: number
  label?: string
  /** Who attached it — they, the plan's author and a leader may remove it. */
  by?: string
}

/** Ten, then stop. The bubble row is one line at this many on the narrowest phone. */
export const MAX_ITEMS = 10

type KindMeta = {
  kind: ItemKind
  /** Row label in the menu, and the viewer's title. */
  label: string
  /** The one line under it in the menu. */
  blurb: string
  /** Placeholder in the entry field. */
  placeholder: string
  /** The longer note in the entry sheet — what to paste and what happens after. */
  hint: string
  /** Plays inside the card instead of navigating away. */
  embeds: boolean
  /** Hosts that make this kind the obvious guess for a pasted URL. */
  hosts?: RegExp
}

export const ITEM_KINDS: KindMeta[] = [
  {
    kind: 'place',
    label: 'place',
    blurb: 'search it, drop a pin, or use where you are',
    placeholder: 'name this place',
    hint: 'Drag the map to move the pin — it sits where the plan is, not where you are. The name is yours to edit; the pin is what gets people there.',
    embeds: true,
  },
  {
    kind: 'ticket',
    label: 'tickets',
    blurb: 'paste the booking link — BookMyShow, District…',
    placeholder: 'paste the booking link',
    hint: 'From BookMyShow, District, Namma Yatri, the turf’s own page — whatever you booked on. Tapping it later just opens that page.',
    embeds: false,
    hosts: /(^|\.)(bookmyshow\.com|district\.in|insider\.in|zomato\.com|eventbrite\.[a-z.]+|ticketmaster\.[a-z.]+|nammayatri\.in)$/,
  },
  {
    kind: 'pay',
    label: 'bill split',
    blurb: 'a GPay or PhonePe link — no amounts stored',
    placeholder: 'a GPay or PhonePe link',
    hint: 'Whatever your app gives you when you ask for money. We store the link, never an amount and never who owes what.',
    embeds: false,
    hosts: /(^|\.)(phonepe\.com|pay\.google\.com|paytm\.me|razorpay\.com)$/,
  },
  {
    kind: 'video',
    label: 'video',
    blurb: 'a YouTube link — plays right on the card',
    placeholder: 'youtube.com/watch?v=…',
    hint: 'A YouTube link — trailer, review, someone’s vlog of the same trek. It plays on the card itself, so nobody leaves the plan to watch it.',
    embeds: true,
    hosts: /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/,
  },
  {
    kind: 'music',
    label: 'music',
    blurb: 'a Spotify playlist — plays right on the card',
    placeholder: 'open.spotify.com/playlist/…',
    hint: 'A Spotify playlist, album or track. The playlist for the drive, one tap from the plan.',
    embeds: true,
    hosts: /(^|\.)(spotify\.com|soundcloud\.com)$/,
  },
  {
    kind: 'photos',
    label: 'photos',
    blurb: 'a Drive or Google Photos album link',
    placeholder: 'a Drive or Google Photos album link',
    hint: 'Set the album to “anyone with the link” first, or the others hit a permission wall. Adding it after the plan works fine.',
    embeds: false,
    hosts: /(^|\.)(drive\.google\.com|photos\.google\.com|photos\.app\.goo\.gl|icloud\.com)$/,
  },
  {
    kind: 'chat',
    label: 'group chat',
    blurb: 'a WhatsApp invite link — anyone here can join',
    placeholder: 'chat.whatsapp.com/…',
    hint: 'The group’s invite link, from Group info → Invite via link. Anyone on this plan can join with it, so use a group for the plan rather than your main one.',
    embeds: false,
    hosts: /(^|\.)(whatsapp\.com|wa\.me)$/,
  },
]

const BY_KIND = new Map(ITEM_KINDS.map((k) => [k.kind, k]))

export function itemMeta(kind: ItemKind): KindMeta {
  return BY_KIND.get(kind) ?? BY_KIND.get('ticket')!
}

export function newItemId(): string {
  // Good enough for a list capped at ten; not a security boundary.
  return Math.random().toString(36).slice(2, 10)
}

/**
 * Which kind a pasted URL most likely is — used to warn when someone has the
 * wrong sheet open, not to reclassify silently.
 */
export function detectKind(raw: string): ItemKind | null {
  const url = raw.trim()
  if (!url) return null
  if (/^upi:\/\//i.test(url)) return 'pay'
  let host = ''
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    return null
  }
  if (/(^|\.)(maps\.google\.com|maps\.app\.goo\.gl)$/.test(host)) return 'place'
  for (const meta of ITEM_KINDS) if (meta.hosts?.test(host)) return meta.kind
  return null
}

/** http(s) for everything; upi: additionally for the bill split. */
export function isUsableUrl(url: string, kind: ItemKind): boolean {
  const u = url.trim()
  if (/^https?:\/\/.+/i.test(u)) return true
  return kind === 'pay' && /^upi:\/\/.+/i.test(u)
}

export function isComplete(item: PlanItem): boolean {
  if (item.kind === 'place') {
    return typeof item.lat === 'number' && typeof item.lng === 'number'
  }
  return Boolean(item.url && isUsableUrl(item.url, item.kind))
}

/**
 * Whether this viewer may take an item off a plan: the person who added it, the
 * plan's author, or a community leader.
 */
export function canRemoveItem(
  item: PlanItem,
  viewerId: string,
  authorId: string,
  viewerLeads: boolean
): boolean {
  return item.by === viewerId || authorId === viewerId || viewerLeads
}

/**
 * Anything unrecognised is dropped rather than trusted — this arrives as
 * free-form JSON from the database and ends up as an href or an iframe src.
 */
export function parseItems(value: unknown): PlanItem[] {
  if (!Array.isArray(value)) return []
  const out: PlanItem[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue
    const entry = raw as Record<string, unknown>
    const kind = entry.kind
    if (typeof kind !== 'string' || !BY_KIND.has(kind as ItemKind)) continue
    const item: PlanItem = {
      id: typeof entry.id === 'string' && entry.id ? entry.id : newItemId(),
      kind: kind as ItemKind,
      by: typeof entry.by === 'string' ? entry.by : undefined,
    }
    if (item.kind === 'place') {
      if (typeof entry.lat === 'number' && typeof entry.lng === 'number') {
        item.lat = entry.lat
        item.lng = entry.lng
      }
      if (typeof entry.label === 'string') item.label = entry.label
      // A place with neither a pin nor a name is nothing at all.
      if (item.lat === undefined && !item.label) continue
    } else {
      if (typeof entry.url !== 'string' || !isUsableUrl(entry.url, item.kind)) continue
      item.url = entry.url.trim()
    }
    out.push(item)
    if (out.length >= MAX_ITEMS) break
  }
  return out
}

/**
 * Plans saved before this existed: the `links` array from migration 005, the
 * three legacy columns before that, and the typed venue as a place with a name
 * but no pin. Those still open — the journey falls back to a map search.
 */
export function itemsFromLegacy(row: {
  venue?: string | null
  links?: unknown
  link?: string | null
  pay_link?: string | null
  photos_link?: string | null
}): PlanItem[] {
  const out: PlanItem[] = []
  if (row.venue) out.push({ id: newItemId(), kind: 'place', label: row.venue })

  const fromLinks = Array.isArray(row.links) ? row.links : []
  for (const raw of fromLinks) {
    if (!raw || typeof raw !== 'object') continue
    const entry = raw as { kind?: unknown; url?: unknown }
    if (typeof entry.url !== 'string') continue
    const guessed = (BY_KIND.has(entry.kind as ItemKind) ? entry.kind : detectKind(entry.url)) as
      | ItemKind
      | null
    const kind = guessed && guessed !== 'place' ? guessed : 'ticket'
    if (isUsableUrl(entry.url, kind)) out.push({ id: newItemId(), kind, url: entry.url })
  }

  if (!fromLinks.length) {
    if (row.link) {
      const kind = detectKind(row.link)
      out.push({
        id: newItemId(),
        kind: kind && kind !== 'place' ? kind : 'ticket',
        url: row.link,
      })
    }
    if (row.pay_link) out.push({ id: newItemId(), kind: 'pay', url: row.pay_link })
    if (row.photos_link) out.push({ id: newItemId(), kind: 'photos', url: row.photos_link })
  }

  return out.slice(0, MAX_ITEMS)
}

/** The embedded route from the viewer's own pin, or a plain search if there is no pin. */
export function journeyEmbedFor(
  item: PlanItem,
  from: { lat: number; lng: number } | null
): string {
  const dest =
    item.lat !== undefined && item.lng !== undefined
      ? `${item.lat},${item.lng}`
      : encodeURIComponent(item.label ?? '')
  if (from) return `https://maps.google.com/maps?saddr=${from.lat},${from.lng}&daddr=${dest}&output=embed`
  return `https://maps.google.com/maps?q=${dest}&output=embed`
}

/** Hand-off to Google Maps for turn-by-turn. */
export function journeyLinkFor(item: PlanItem): string {
  const dest =
    item.lat !== undefined && item.lng !== undefined
      ? `${item.lat},${item.lng}`
      : encodeURIComponent(item.label ?? '')
  return `https://www.google.com/maps/dir/?api=1&destination=${dest}`
}
