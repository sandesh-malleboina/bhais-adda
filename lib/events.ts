export type EventKind = 'movie' | 'trek' | 'trip' | 'food' | 'fest' | 'home' | 'train' | 'sport' | 'other'

export type KindMeta = {
  key: EventKind
  emoji: string
  label: string
  titleHint: string
  bodyHint: string
}

/** The one-tap presets. Tapping a chip prefills kind, emoji and the hints. */
export const EVENT_KINDS: KindMeta[] = [
  { key: 'movie', emoji: '🎬', label: 'movie', titleHint: 'Movie: ',  bodyHint: 'which show, which screen, how many tickets?' },
  { key: 'trek',  emoji: '🥾', label: 'trek',  titleHint: 'Trek: ',   bodyHint: 'where, how early do we leave, whose car?' },
  { key: 'trip',  emoji: '✈️', label: 'trip',  titleHint: 'Trip: ',   bodyHint: 'how many days, rough budget, who’s booking?' },
  { key: 'food',  emoji: '🍜', label: 'food',  titleHint: 'Food: ',   bodyHint: 'which place, what time, table for how many?' },
  { key: 'fest',  emoji: '🎪', label: 'fest',  titleHint: 'Fest: ',   bodyHint: 'which fest, passes sorted or not?' },
  { key: 'home',  emoji: '🏠', label: 'home',  titleHint: 'At my place: ', bodyHint: 'what are we doing, what should people bring?' },
  { key: 'train', emoji: '🚆', label: 'train', titleHint: 'Train: ',  bodyHint: 'which train, booked or waitlist, return plan?' },
  { key: 'sport', emoji: '⚽', label: 'sport', titleHint: 'Game: ',   bodyHint: 'turf, cricket, badminton? which ground, how many needed?' },
  { key: 'other', emoji: '📌', label: 'other', titleHint: '',         bodyHint: 'what’s the plan?' },
]

/**
 * The chips offered in the composer. 'other' is deliberately absent: it was a
 * "no preset" escape hatch, and the write-a-plan-from-scratch box below the
 * chips already is one. It stays in EVENT_KINDS so plans already saved against
 * it still resolve.
 */
export const PICKABLE_KINDS: KindMeta[] = EVENT_KINDS.filter((k) => k.key !== 'other')

export function kindOf(key: string): KindMeta {
  return EVENT_KINDS.find((k) => k.key === key) ?? EVENT_KINDS[EVENT_KINDS.length - 1]
}

/** A short grid of emojis for the profile badge. No picker library needed. */
export const BADGE_EMOJIS = [
  '😎','😄','🤓','🥳','😴','🤒','🧘','🏃','🚴','🏋️',
  '🎧','🎸','🎮','📚','💻','☕','🍺','🍕','🌮','🍦',
  '✈️','🏖️','🏔️','🚗','🛵','🏠','🌱','🐶','🐱','🌸',
  '⚽','🏏','🎾','🎯','🎲','🎬','📷','🎤','🖌️','✍️',
  '🔥','⭐','💤','🫡','🙌','🤝','❤️','🌍','🤷',
]
