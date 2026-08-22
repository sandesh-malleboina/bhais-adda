#!/usr/bin/env node
/*
 * One-shot setup for a demo-ready community:
 *   node scripts/seed-adda.mjs "<leader email>" <slug> "<name>"
 *
 * Creates the community if it is missing, makes that email its leader, fills it
 * with members who have pins and statuses, and puts real plans on the board —
 * upcoming and past, with votes, RSVPs and a couple of ghosts, so every state
 * the UI can render actually has something in it.
 *
 * Idempotent: re-running updates rather than duplicating.
 */
import { admin } from './_env.mjs'

const [emailArg, slugArg, nameArg] = process.argv.slice(2)
if (!emailArg || !slugArg) {
  console.error('Usage: node scripts/seed-adda.mjs <leader-email> <slug> [name]')
  process.exit(1)
}
const leaderEmail = emailArg.toLowerCase()
const slug = slugArg
const name = nameArg || slug

/**
 * Mirrors lib/items.ts for the handful of hosts seeded here. The place gets real
 * coordinates so the seeded plans exercise the pin path, not just the legacy
 * name-only fallback.
 */
const PLACES = {
  'Skandagiri': [13.5049, 77.6866],
  'Naru Noodle Bar, Bengaluru': [12.9698, 77.5972],
  'Rex Theatre, Brigade Road': [12.9724, 77.6079],
  'Play Arena, Sarjapur Road, Bengaluru': [12.9096, 77.6874],
  'Embassy International Riding School, Bengaluru': [13.1512, 77.6291],
  'Gokarna': [14.5479, 74.3188],
  'Alsisar Mahal, Rajasthan': [28.0154, 75.2807],
  'Nagarjuna, Residency Road, Bengaluru': [12.9679, 77.6033],
  'KSR Bengaluru City Junction': [12.9784, 77.5713],
}

let itemSeq = 0
function planItems(plan) {
  const out = []
  const at = PLACES[plan.venue]
  if (plan.venue) {
    out.push({
      id: 'seed' + (++itemSeq),
      kind: 'place',
      label: plan.venue,
      ...(at ? { lat: at[0], lng: at[1] } : {}),
    })
  }
  for (const [url, forced] of [[plan.link, null], [plan.pay, 'pay'], [plan.photos, 'photos'], [plan.chat, 'chat']]) {
    if (!url) continue
    const kind = forced ?? detectKind(url)
    out.push({ id: 'seed' + (++itemSeq), kind: kind === 'other' ? 'ticket' : kind, url })
  }
  return out.slice(0, 10)
}

/** Mirrors detectKind() in lib/items.ts, for the handful of hosts seeded here. */
function detectKind(url) {
  const host = (() => { try { return new URL(url).hostname.toLowerCase() } catch { return '' } })()
  if (/^upi:\/\//i.test(url)) return 'pay'
  if (/youtube\.com$|youtu\.be$/.test(host)) return 'video'
  if (/spotify\.com$/.test(host)) return 'music'
  if (/whatsapp\.com$/.test(host)) return 'chat'
  if (/drive\.google\.com$|photos\.app\.goo\.gl$/.test(host)) return 'photos'
  return 'other'
}

const db = admin()

// ---------------------------------------------------------------- the leader
const { data: userList, error: listErr } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 })
if (listErr) {
  // Without this the next check reports "no auth user", which sends you looking
  // for a missing account when the real problem was the API call.
  console.error('Could not list users:', listErr.message)
  process.exit(1)
}
const leader = userList?.users?.find((u) => u.email?.toLowerCase() === leaderEmail)
if (!leader) {
  console.error(`No auth user for ${leaderEmail}. Known: ${userList?.users?.map((u) => u.email).join(', ')}`)
  console.error('They must sign in with Google once first.')
  process.exit(1)
}

// --------------------------------------------------------------- community
let { data: community } = await db.from('communities').select('id, name').eq('slug', slug).maybeSingle()
if (!community) {
  const { data, error } = await db
    .from('communities')
    .insert({ name, slug, center_lat: 12.9716, center_lng: 77.5946, created_by: leader.id })
    .select('id, name')
    .single()
  if (error) {
    console.error('Could not create community:', error.message)
    process.exit(1)
  }
  community = data
  console.log(`+ community "${community.name}" (${slug})`)
} else {
  console.log(`= community "${community.name}" (${slug}) already existed`)
}

// One-leader-per-community is a unique partial index now, so promoting someone
// while a different person still holds the role is rejected outright. Demote the
// incumbent first, in that order, and check the error — an ignored failure here
// silently leaves the wrong person in charge, which is exactly what happened.
const { error: demoteErr } = await db
  .from('memberships')
  .update({ role: 'member' })
  .eq('community_id', community.id)
  .eq('role', 'leader')
  .neq('user_id', leader.id)
if (demoteErr) {
  console.error('Could not step down the current leader:', demoteErr.message)
  process.exit(1)
}

const { error: promoteErr } = await db
  .from('memberships')
  .upsert({ community_id: community.id, user_id: leader.id, role: 'leader' })
if (promoteErr) {
  console.error(`Could not make ${leaderEmail} leader:`, promoteErr.message)
  process.exit(1)
}
console.log(`= ${leaderEmail} is leader`)

// Give the leader a profile so their own pin renders.
const { data: leaderProfile } = await db.from('profiles').select('id').eq('id', leader.id).maybeSingle()
if (!leaderProfile) {
  await db.from('profiles').insert({
    id: leader.id,
    display_name: 'Sandesh',
    emoji: '🏍️',
    status: 'around most evenings',
    lat: 12.9784,
    lng: 77.6408,
    area_label: 'Indiranagar, Bengaluru',
  })
  console.log('+ leader profile with a pin')
}

// ----------------------------------------------------------------- members
// away_until is set on two of them so the MIA pin state has something to show.
const PEOPLE = [
  ['Rahul Menon',     'Indiranagar, Bengaluru',     12.9719, 77.6412, '🎧', 'free most weekends', null],
  ['Sneha Iyer',      'Koramangala, Bengaluru',     12.9352, 77.6245, '☕', 'new job, no leaves till Nov', null],
  ['Arjun Nair',      'HSR Layout, Bengaluru',      12.9121, 77.6446, '🏋️', 'gym at 6, free after 8', null],
  ['Divya Rao',       'Jayanagar, Bengaluru',       12.9250, 77.5938, '📚', null, null],
  ['Karthik Shetty',  'Whitefield, Bengaluru',      12.9698, 77.7500, '🚗', 'have a car, will drive', null],
  ['Meera Krishnan',  'Malleshwaram, Bengaluru',    13.0035, 77.5709, '🌸', 'back in town', null],
  ['Vikram Desai',    'Bellandur, Bengaluru',       12.9260, 77.6762, '🎮', 'ranked till 2am, dont judge', null],
  ['Ananya Pillai',   'Basavanagudi, Bengaluru',    12.9420, 77.5730, '✈️', 'in Goa, back soon', '2026-09-14'],
  ['Rohan Gupta',     'Hebbal, Bengaluru',          13.0358, 77.5970, '🥾', 'trek anytime', null],
  ['Nisha Verma',     'Sarjapur Road, Bengaluru',   12.9010, 77.6870, '🐶', 'dog needs walking, join me', null],
  ['Aditya Kulkarni', 'Rajajinagar, Bengaluru',     12.9890, 77.5520, '🎸', 'jam room booked sundays', null],
  ['Pooja Bhat',      'Electronic City, Bengaluru', 12.8399, 77.6770, '😴', 'WFH, always around', null],
  ['Tejas Rao',       'Banashankari, Bengaluru',    12.9250, 77.5460, '⚽', 'turf every saturday', null],
  ['Kavya Suresh',    'Yelahanka, Bengaluru',       13.1007, 77.5963, '📷', 'shooting a wedding this month', '2026-09-02'],
]

const ids = { [leader.id]: 'Sandesh' }

for (const [person, area, lat, lng, emoji, status, away] of PEOPLE) {
  const email = `demo.${person.toLowerCase().replace(/[^a-z]+/g, '.')}@bhais-adda.test`
  let userId
  const created = await db.auth.admin.createUser({
    email,
    password: crypto.randomUUID(),
    email_confirm: true,
    user_metadata: { full_name: person },
  })
  if (created.error) {
    userId = userList?.users?.find((u) => u.email === email)?.id
    if (!userId) {
      const { data: again } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 })
      userId = again?.users?.find((u) => u.email === email)?.id
    }
    if (!userId) {
      console.error(`  skip ${person}: ${created.error.message}`)
      continue
    }
  } else {
    userId = created.data.user.id
  }

  await db.from('profiles').upsert({
    id: userId,
    display_name: person,
    emoji,
    status,
    lat,
    lng,
    area_label: area,
    away_until: away,
  })
  await db.from('memberships').upsert({ community_id: community.id, user_id: userId, role: 'member' })
  ids[userId] = person
}
console.log(`= ${PEOPLE.length} members with pins`)

const roster = Object.keys(ids)
const pick = (n, offset = 0) => roster.slice(offset, offset + n)

// ------------------------------------------------------------------- plans
// Dates are passed in rather than computed from a clock so a re-run is stable.
const today = new Date()
const day = (delta) => {
  const d = new Date(today)
  d.setDate(d.getDate() + delta)
  return d.toISOString().slice(0, 10)
}

const PLANS = [
  { kind: 'trek', title: 'Skandagiri sunrise trek', on: day(1), at: '04:30',
    body: 'Leaving Silk Board at 2 AM. Two cars. Maggi at the top, obviously.',
    venue: 'Skandagiri', ups: 8, downs: 1, coming: 5, ghosts: 0,
    // A real venue string makes the journey iframe resolvable.
    pay: 'https://upi-example.test/pay?pa=demo@upi&am=450',
    photos: null, link: null },

  { kind: 'movie', title: 'late show, Rex', on: day(3), at: '22:45',
    body: 'Trailer below. The point is the parking-lot chai after.',
    venue: 'Rex Theatre, Brigade Road', ups: 4, downs: 2, coming: 3, ghosts: 0,
    // Recognised by youtubeId() so the card renders an inline player.
    link: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    pay: null, photos: null },

  { kind: 'food', title: 'ramen at Naru', on: day(5), at: '20:30',
    body: 'Booked for eight. Say yes only if you are actually coming.',
    venue: 'Naru Noodle Bar, Bengaluru', ups: 6, downs: 0, coming: 4, ghosts: 0,
    pay: 'https://upi-example.test/pay?pa=demo@upi&am=900',
    link: null, photos: null },

  { kind: 'home', title: 'at my place, records and biryani', on: day(8), at: '19:00',
    body: 'Bring something to eat. Playlist is open, add to it.',
    venue: null, ups: 5, downs: 0, coming: 5, ghosts: 0,
    // Recognised by spotifyEmbed() so the card embeds the playlist.
    link: 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M',
    pay: null, photos: null },

  { kind: 'sport', title: 'turf at 10, Play Arena', on: day(12), at: '22:00',
    body: 'Need 2 more or we are playing 5-a-side with 4.',
    venue: 'Play Arena, Sarjapur Road, Bengaluru', ups: 11, downs: 0, coming: 8, ghosts: 0,
    pay: 'https://upi-example.test/pay?pa=demo@upi&am=250',
    chat: 'https://chat.whatsapp.com/ExampleGroupInvite',
    link: null, photos: null },

  { kind: 'fest', title: 'Echoes of Earth', on: day(19), at: '16:00',
    body: 'Passes are live. Lineup video on the site.',
    venue: 'Embassy International Riding School, Bengaluru', ups: 9, downs: 1, coming: 6, ghosts: 0,
    // Not YouTube or Spotify, so this renders as a plain "tickets" chip.
    link: 'https://www.echoesofearth.in/',
    pay: null, photos: null },

  { kind: 'trip', title: 'Gokarna, three days', on: day(24), at: null,
    body: 'Sleeper bus Friday night, back Monday morning. Rough split 4.5k each.',
    venue: 'Gokarna', ups: 9, downs: 1, coming: 6, ghosts: 0,
    pay: 'https://upi-example.test/pay?pa=demo@upi&am=4500',
    chat: 'https://chat.whatsapp.com/ExampleTripGroup',
    link: null, photos: null },

  // Past — these fill "the lore", including the ghost list and photo albums.
  { kind: 'fest', title: 'Magnetic Fields, Alsisar', on: day(-9), at: '16:00',
    body: 'Day two was better. Someone still owes me for the cab.',
    venue: 'Alsisar Mahal, Rajasthan', ups: 12, downs: 1, coming: 7, ghosts: 2,
    photos: 'https://photos.app.goo.gl/example-album-1',
    link: 'https://open.spotify.com/album/1ATL5GLyefJaxhQzSPVrLX',
    pay: null },

  { kind: 'food', title: 'biryani run, Nagarjuna', on: day(-16), at: '13:30',
    body: 'Twelve people, one table. It worked somehow.',
    venue: 'Nagarjuna, Residency Road, Bengaluru', ups: 7, downs: 0, coming: 6, ghosts: 1,
    photos: 'https://photos.app.goo.gl/example-album-2',
    link: null, pay: null },

  { kind: 'train', title: 'Chennai for the weekend', on: day(-30), at: '06:00',
    body: 'Shatabdi both ways. Beach, filter coffee, back Sunday night.',
    venue: 'KSR Bengaluru City Junction', ups: 6, downs: 2, coming: 4, ghosts: 0,
    link: 'https://www.youtube.com/watch?v=ZbZSe6N_BXs',
    photos: null, pay: null },
]

// Start clean so re-running does not stack duplicate plans.
await db.from('events').delete().eq('community_id', community.id)

let n = 0
for (const plan of PLANS) {
  const author = roster[n % roster.length]
  const row = {
      community_id: community.id,
      author_id: author,
      kind: plan.kind,
      title: plan.title,
      description: plan.body,
      starts_on: plan.on,
      starts_at: plan.at,
      ups: plan.ups,
      downs: plan.downs,
      venue: plan.venue,
      // Every shape: `items` is the source of truth, `links` and the three
      // legacy columns are the fallback for a client on an older build.
      items: planItems(plan),
      links: [
        ...(plan.link ? [{ kind: detectKind(plan.link), url: plan.link }] : []),
        ...(plan.pay ? [{ kind: 'pay', url: plan.pay }] : []),
        ...(plan.photos ? [{ kind: 'photos', url: plan.photos }] : []),
        ...(plan.chat ? [{ kind: 'chat', url: plan.chat }] : []),
      ],
      link: plan.link ?? null,
      pay_link: plan.pay ?? null,
      photos_link: plan.photos ?? null,
  }

  // Degrade the same way the app does rather than losing the plan: drop the
  // column the database does not have yet and try again. Anything dropped is
  // re-derived on read from the legacy columns.
  let { data: event, error } = await db.from('events').insert(row).select('id').single()
  for (const column of ['items', 'links']) {
    if (!error || !new RegExp(column, 'i').test(error.message)) break
    const { [column]: _dropped, ...rest } = row
    ;({ data: event, error } = await db.from('events').insert(rest).select('id').single())
  }
  if (error) {
    console.error(`  skip plan "${plan.title}": ${error.message}`)
    continue
  }

  // Votes that actually add up to the ups/downs shown on the card.
  const voters = pick(plan.ups + plan.downs, 0)
  const votes = voters.map((user_id, i) => ({
    event_id: event.id,
    user_id,
    value: i < plan.ups ? 1 : -1,
  }))
  if (votes.length) await db.from('event_votes').upsert(votes)

  // Who said they are coming, and who then did not show.
  const attendees = pick(plan.coming, 1)
  if (attendees.length) {
    await db.from('event_rsvps').upsert(
      attendees.map((user_id, i) => ({
        event_id: event.id,
        user_id,
        ghosted: i < plan.ghosts,
      }))
    )
  }
  n += 1
}
console.log(`= ${PLANS.length} plans (${PLANS.filter((p) => p.on >= day(0)).length} upcoming, ${PLANS.filter((p) => p.on < day(0)).length} in the lore)`)

console.log(`\nDone. Open /c/${slug} as ${leaderEmail}.`)
console.log('Demo members are auth users on @bhais-adda.test — delete them from')
console.log('Supabase (Authentication -> Users) when you no longer want them.')
