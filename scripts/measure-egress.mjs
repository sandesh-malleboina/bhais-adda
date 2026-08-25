#!/usr/bin/env node
/**
 * How much does one person using this app actually cost?
 *
 * Runs the same queries the app runs, against your own data, and reports the
 * bytes on the wire — raw and gzipped, because Supabase compresses. The free
 * tiers are quoted in gigabytes of egress and in request counts, and neither is
 * possible to reason about from a plan page alone: it needs the size of a real
 * roster and a real board.
 *
 * Read-only. Uses the service role because it must not depend on being logged in
 * as a particular member, and because RLS changes which rows come back but not
 * how big they are.
 *
 *   npm run measure
 *
 * The numbers in README's "What this can carry" section come from here. Re-run it
 * after anything that changes what a page fetches.
 */
import { gzipSync } from 'node:zlib'
import { loadEnv, need } from './_env.mjs'

loadEnv()
const URL_ = need('NEXT_PUBLIC_SUPABASE_URL')
const KEY = need('SUPABASE_SERVICE_ROLE_KEY')
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}` }

async function get(pathAndQuery) {
  const res = await fetch(`${URL_}/rest/v1/${pathAndQuery}`, { headers })
  return { ok: res.ok, text: await res.text() }
}

async function measure(label, pathAndQuery) {
  const { ok, text } = await get(pathAndQuery)
  if (!ok) return { label, error: JSON.parse(text).message ?? text.slice(0, 100) }
  let rows = '?'
  try {
    const parsed = JSON.parse(text)
    rows = Array.isArray(parsed) ? parsed.length : 1
  } catch {
    /* not JSON — the byte count is still the point */
  }
  return { label, rows, raw: Buffer.byteLength(text), gz: gzipSync(Buffer.from(text), { level: 6 }).length }
}

function report(title, results) {
  console.log(title)
  let raw = 0
  let gz = 0
  for (const r of results) {
    if (r.error) {
      console.log(`  ${r.label.padEnd(30)} — ${r.error}`)
      continue
    }
    console.log(
      `  ${r.label.padEnd(30)} ${String(r.rows).padStart(4)} rows  ` +
        `${String(r.raw).padStart(7)} B  →  ${String(r.gz).padStart(6)} B gzipped`
    )
    raw += r.raw
    gz += r.gz
  }
  console.log(`  ${'—'.padEnd(30)} ${''.padStart(4)}       ${String(raw).padStart(7)} B  →  ${String(gz).padStart(6)} B\n`)
  return gz
}

const communities = JSON.parse((await get('communities?select=id,name,slug')).text)
if (!Array.isArray(communities) || communities.length === 0) {
  console.error('No communities to measure. Seed one first.')
  process.exit(1)
}
// The biggest one is the honest one to quote.
const counts = await Promise.all(
  communities.map(async (c) => {
    const members = JSON.parse((await get(`memberships?select=user_id&community_id=eq.${c.id}`)).text)
    return { c, n: Array.isArray(members) ? members.length : 0 }
  })
)
counts.sort((a, b) => b.n - a.n)
const community = counts[0].c

const events = JSON.parse((await get(`events?select=id&community_id=eq.${community.id}`)).text)
const ids = events.map((e) => e.id)
const inIds = ids.length ? `(${ids.join(',')})` : '(00000000-0000-0000-0000-000000000000)'

console.log(`Supabase: ${URL_}`)
console.log(`Measuring against: ${community.name} — ${counts[0].n} members, ${ids.length} plans\n`)

const shell = report('app shell — every page load', [
  await measure('profiles (your own row)', 'profiles?select=*&limit=1'),
  await measure('memberships + communities', 'memberships?select=role,communities!inner(*)&limit=10'),
  await measure('app_admins probe', 'app_admins?select=email&limit=1'),
])

const map = report('the map', [
  await measure('community_members (roster)', `community_members?select=*&community_id=eq.${community.id}`),
])

const board = report('the scenes board', [
  await measure('events', `events?select=*&community_id=eq.${community.id}`),
  await measure('authors', 'profiles?select=id,display_name,avatar_url&limit=20'),
  await measure('your votes', `event_votes?select=event_id,value&event_id=in.${inIds}&limit=20`),
  await measure('rsvps + profiles', `event_rsvps_with_profile?select=*&event_id=in.${inIds}`),
  await measure('ghosters', `community_ghosters?select=*&community_id=eq.${community.id}`),
])

const notes = report('your notes — only when the pad is opened', [
  await measure('notes (one row)', 'notes?select=body&limit=1'),
])

// Chat's live updates arrive over a WebSocket, not this REST cost — this is
// only the one-time backfill a sheet loads on open. Realtime's own footprint
// isn't in Supabase's egress metering the way these queries are.
const chat = report('the group chat — only when the sheet is opened', [
  await measure(
    'messages (last 200, on open)',
    `messages_with_author?select=*&community_id=eq.${community.id}&order=created_at.desc&limit=200`
  ),
])

const session = shell + map + board
const kb = (b) => (b / 1024).toFixed(1)
console.log(`one session, map only:        ${kb(shell + map)} kB gzipped`)
console.log(`one session, map + board:     ${kb(session)} kB gzipped`)
console.log(`  … and opening the notes:   ${kb(session + notes)} kB gzipped`)
console.log(`  … and opening the chat:    ${kb(session + chat)} kB gzipped\n`)

// The free-tier arithmetic. Egress is the only Supabase limit this app can
// plausibly reach; the assumption is stated so it can be argued with.
const SESSIONS_PER_MONTH = 45 // 1.5 a day
const monthly = session * SESSIONS_PER_MONTH
const FREE_EGRESS = 5 * 1024 ** 3
console.log(`At ${SESSIONS_PER_MONTH} sessions a month that is ${kb(monthly)} kB per member.`)
console.log(
  `Supabase's 5 GB free egress therefore carries about ` +
    `${Math.round(FREE_EGRESS / monthly / 100) * 100} monthly-active members.`
)
console.log('Avatars are excluded on purpose: they are served max-age=31536000, so')
console.log('each one is fetched once per photo and then comes from the browser cache.')
