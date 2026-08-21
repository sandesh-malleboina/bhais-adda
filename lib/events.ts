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
  { key: 'movie', emoji: '🎬', label: 'Movie', titleHint: 'Movie: ',  bodyHint: 'Which show, which screen, how many tickets?' },
  { key: 'trek',  emoji: '🥾', label: 'Trek',  titleHint: 'Trek: ',   bodyHint: 'Where, how early do we leave, whose car?' },
  { key: 'trip',  emoji: '✈️', label: 'Trip',  titleHint: 'Trip: ',   bodyHint: 'How many days, rough budget, who is booking?' },
  { key: 'food',  emoji: '🍜', label: 'Food',  titleHint: 'Food: ',   bodyHint: 'Which place, what time, table for how many?' },
  { key: 'fest',  emoji: '🎪', label: 'Fest',  titleHint: 'Fest: ',   bodyHint: 'Which fest, passes sorted or not?' },
  { key: 'home',  emoji: '🏠', label: 'Home',  titleHint: 'At my place: ', bodyHint: 'What are we doing, what should people bring?' },
  { key: 'train', emoji: '🚆', label: 'Train', titleHint: 'Train: ',  bodyHint: 'Which train, booked or waitlist, return plan?' },
  { key: 'sport', emoji: '⚽', label: 'Sport', titleHint: 'Game: ',   bodyHint: 'Turf football, cricket, badminton? Which ground, how many needed?' },
  { key: 'other', emoji: '📌', label: 'Other', titleHint: '',         bodyHint: 'What is the plan?' },
]

export function kindOf(key: string): KindMeta {
  return EVENT_KINDS.find((k) => k.key === key) ?? EVENT_KINDS[EVENT_KINDS.length - 1]
}

/** A short grid of emojis for the profile badge. No picker library needed. */
export const BADGE_EMOJIS = [
  '😎','😄','🤓','🥳','😴','🤒','🧘','🏃','🚴','🏋️',
  '🎧','🎸','🎮','📚','💻','☕','🍺','🍕','🌮','🍦',
  '✈️','🏖️','🏔️','🚗','🛵','🏠','🌱','🐶','🐱','🌸',
  '⚽','🏏','🎾','🎯','🎲','🎬','📷','🎤','🖌️','✍️',
  '🔥','⭐','💤','🫡','🙌','🤝','❤️','🌍',
]
