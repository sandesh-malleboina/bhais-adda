#!/usr/bin/env node
// Fills a community with fake members so the map has something on it.
//   node scripts/seed-demo.mjs bengaluru
import { admin } from './_env.mjs'

const slug = process.argv[2]
if (!slug) {
  console.error('Usage: node scripts/seed-demo.mjs <community-slug>')
  process.exit(1)
}

const PEOPLE = [
  ['Rahul Menon',      'Indiranagar, Bengaluru',   12.9719, 77.6412, '🎧', 'Free most weekends'],
  ['Sneha Iyer',       'Koramangala, Bengaluru',   12.9352, 77.6245, '☕', 'New job, no leaves till Nov'],
  ['Arjun Nair',       'HSR Layout, Bengaluru',    12.9121, 77.6446, '🏋️', 'Gym at 6, free after 8'],
  ['Divya Rao',        'Jayanagar, Bengaluru',     12.9250, 77.5938, '📚', null],
  ['Karthik Shetty',   'Whitefield, Bengaluru',    12.9698, 77.7500, '🚗', 'Have a car, will drive'],
  ['Meera Krishnan',   'Malleshwaram, Bengaluru',  13.0035, 77.5709, '🌸', 'Back in town'],
  ['Vikram Desai',     'Bellandur, Bengaluru',     12.9260, 77.6762, '🎮', null],
  ['Ananya Pillai',    'Basavanagudi, Bengaluru',  12.9420, 77.5730, '✈️', 'In Goa till the 14th'],
  ['Rohan Gupta',      'Hebbal, Bengaluru',        13.0358, 77.5970, '🥾', 'Trek anytime'],
  ['Nisha Verma',      'Sarjapur Road, Bengaluru', 12.9010, 77.6870, '🐶', 'Dog needs walking, join me'],
  ['Aditya Kulkarni',  'Rajajinagar, Bengaluru',   12.9890, 77.5520, '🎸', null],
  ['Pooja Bhat',       'Electronic City, Bengaluru', 12.8399, 77.6770, '😴', 'WFH, always around'],
]

const db = admin()

const { data: community, error: commErr } = await db
  .from('communities')
  .select('id, name')
  .eq('slug', slug)
  .maybeSingle()

if (commErr || !community) {
  console.error(`No community with slug "${slug}". Create it from /admin first.`)
  process.exit(1)
}

for (const [name, area, lat, lng, emoji, status] of PEOPLE) {
  const email = `demo.${name.toLowerCase().replace(/[^a-z]+/g, '.')}@bhais-adda.test`

  let userId
  const created = await db.auth.admin.createUser({
    email,
    password: crypto.randomUUID(),
    email_confirm: true,
    user_metadata: { full_name: name },
  })

  if (created.error) {
    // Already seeded once — find the existing user instead of failing.
    const { data: list } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 })
    userId = list?.users?.find((u) => u.email === email)?.id
    if (!userId) {
      console.error(`Skipping ${name}: ${created.error.message}`)
      continue
    }
  } else {
    userId = created.data.user.id
  }

  await db.from('profiles').upsert({
    id: userId,
    display_name: name,
    emoji,
    status,
    lat,
    lng,
    area_label: area,
  })
  await db.from('memberships').upsert({ community_id: community.id, user_id: userId, role: 'member' })
  console.log(`+ ${name}`)
}

console.log(`\nSeeded ${PEOPLE.length} demo members into ${community.name}.`)
console.log('They are real auth users with random passwords — delete them from the Supabase')
console.log('dashboard (Authentication -> Users, filter "@bhais-adda.test") when you are done.')
