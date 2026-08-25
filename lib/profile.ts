import { hasPin } from './geo'
import type { Profile } from './types'

/**
 * Whether a profile has everything filled in — everything except `away_until`,
 * which is optional by design (most people are never out of town). Drives the
 * red dot on the account icon, nothing else; it's a nudge, not a gate.
 *
 * A field being non-null is enough, deliberately, even when that value is a
 * quick "skip" someone tapped rather than something they actually shared —
 * see the skip buttons on `/me`. Nobody is required to tell the app anything
 * real about themselves to make the dot go away; the pin is the one exception,
 * because it's the map's whole point and can't take a placeholder value.
 */
export function isProfileComplete(profile: Profile | null): boolean {
  if (!profile) return false
  return Boolean(
    profile.display_name.trim() &&
      profile.avatar_url &&
      profile.emoji &&
      profile.status?.trim() &&
      profile.area_label?.trim() &&
      hasPin(profile)
  )
}
