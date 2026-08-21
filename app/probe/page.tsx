'use client'
// TEMPORARY probe — deleted after screenshotting.
import EventCard from '@/components/EventCard'
import type { EventRow } from '@/lib/types'

const base = {
  id: 'p1', community_id: 'c', author_id: 'me', kind: 'movie',
  starts_on: new Date().toISOString().slice(0, 10), starts_at: null,
  ups: 1, downs: 0, created_at: '', edited_at: null,
  author_name: 'Sandesh Malleboina', author_avatar: null,
  venue: null, pay_link: null, photos_link: null,
}

const cards: EventRow[] = [
  { ...base, title: 'Movie:', description: 'https://www.youtube.com/watch?v=OU4Uy9GDouk', link: null },
  { ...base, id: 'p2', title: 'Trek: playlist for the drive',
    description: 'Leaving 4am. Playlist here https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M and bring cash.',
    link: null },
]

export default function Probe() {
  return (
    <div className="mx-auto max-w-2xl space-y-4 p-5">
      {cards.map((e) => (
        <EventCard key={e.id} event={e} rsvps={[]} myVote={1} meId="me" myPin={null}
          canDelete canEdit past={false}
          onVote={() => {}} onDelete={() => {}} onEdit={() => {}}
          onCome={async () => null} onGhostToggle={() => {}} />
      ))}
    </div>
  )
}
