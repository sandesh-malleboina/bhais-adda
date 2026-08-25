import type { EventLink } from './links'
import type { PlanItem } from './items'

export type Role = 'leader' | 'member'

export type Profile = {
  id: string
  display_name: string
  avatar_url: string | null
  emoji: string | null
  status: string | null
  lat: number | null
  lng: number | null
  area_label: string | null
  away_until: string | null
  /**
   * When this account last opened the notification bell. Undefined before
   * migration 008 runs — treat that as "everything is new" is wrong here, so
   * callers fall back to `created_at` (nothing before signup can be new).
   */
  notifications_seen_at?: string
  /**
   * When this account finished the first-login card deck. Null (or, before
   * migration 009 runs, absent) means it hasn't yet — both are treated the
   * same way: show the deck.
   */
  onboarded_at?: string | null
  created_at: string
  updated_at: string
}

export type Community = {
  id: string
  name: string
  slug: string
  center_lat: number
  center_lng: number
  default_zoom: number
  created_by: string | null
  created_at: string
}

/** A row of the community_members view: membership joined to profile. */
export type CommunityMember = {
  community_id: string
  user_id: string
  role: Role
  joined_at: string
  display_name: string
  avatar_url: string | null
  emoji: string | null
  status: string | null
  lat: number | null
  lng: number | null
  area_label: string | null
  away_until: string | null
  /**
   * Whether this person is a super admin. Supplied by the community_members
   * view once migration 002 is applied; undefined before that, so treat it as
   * "unknown" rather than "no".
   */
  is_super?: boolean
}

/**
 * `role` is this user's membership role. `null` means they are not a member at
 * all and are only seeing this community because they are a super admin — which
 * is a real state now that a super admin can hand leadership to someone else
 * and keep oversight without joining.
 */
export type MyCommunity = Community & { role: Role | null }

/** A row of the events_with_author view. */
export type EventRow = {
  id: string
  community_id: string
  author_id: string
  kind: string
  title: string
  description: string
  starts_on: string
  starts_at: string | null
  ups: number
  downs: number
  venue: string | null
  /** Attached items — see lib/items.ts. */
  items: PlanItem[]
  /** Superseded by `items`; still read when migrating an older plan. */
  links: EventLink[]
  /**
   * Legacy single-purpose columns. Still read as a fallback for rows written
   * before migration 005, and still written alongside `links` so a rollback
   * loses nothing. Not the source of truth.
   */
  link: string | null
  pay_link: string | null
  photos_link: string | null
  edited_at: string | null
  created_at: string
  author_name: string | null
  author_avatar: string | null
}

export type Invite = {
  token: string
  community_id: string
  created_by: string | null
  note: string | null
  max_uses: number
  uses: number
  expires_at: string
  revoked: boolean
  created_at: string
}

export type Rsvp = {
  event_id: string
  user_id: string
  ghosted: boolean
  created_at: string
  display_name: string | null
  avatar_url: string | null
}

export type Ghoster = {
  community_id: string
  user_id: string
  display_name: string | null
  avatar_url: string | null
  ghost_count: number
}

/** A row of `messages_with_author` — one line in a community's chat. */
export type Message = {
  id: string
  community_id: string
  author_id: string | null
  body: string
  created_at: string
  author_name: string | null
  author_avatar: string | null
}
