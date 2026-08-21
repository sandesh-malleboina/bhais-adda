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
}

export type MyCommunity = Community & { role: Role }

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
