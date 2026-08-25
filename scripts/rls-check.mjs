#!/usr/bin/env node
/**
 * The security test.
 *
 * Exact home coordinates for a whole city means RLS plus the invite gate *is*
 * the boundary. This script proves both, with throwaway users, and then cleans
 * up after itself. Run it after any change to schema.sql.
 *
 *   npm run check:rls
 */
import { admin, anon, loadEnv, need } from './_env.mjs'

loadEnv()
const db = admin()
const url = need('NEXT_PUBLIC_SUPABASE_URL')
const anonKey = need('NEXT_PUBLIC_SUPABASE_ANON_KEY')

let passed = 0
const failures = []

function check(name, ok, detail = '') {
  if (ok) {
    passed += 1
    console.log(`  ok   ${name}`)
  } else {
    failures.push(name)
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

const stamp = Date.now()
const made = { users: [], communities: [] }

async function makeUser(tag) {
  const email = `rlscheck.${tag}.${stamp}@bhais-adda.test`
  const password = `pw-${crypto.randomUUID()}`
  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `RLS ${tag}` },
  })
  if (error) throw new Error(`createUser(${tag}): ${error.message}`)
  made.users.push(data.user.id)
  await db.from('profiles').upsert({
    id: data.user.id,
    display_name: `RLS ${tag}`,
    lat: 12.97,
    lng: 77.59,
    area_label: 'Test',
  })
  return { id: data.user.id, email, password }
}

async function makeCommunity(name, owner) {
  const { data, error } = await db
    .from('communities')
    .insert({ name, slug: `${name.toLowerCase()}-${stamp}`, created_by: owner.id })
    .select()
    .single()
  if (error) throw new Error(`community(${name}): ${error.message}`)
  made.communities.push(data.id)
  return data
}

async function makeInvite(communityId, owner, overrides = {}) {
  const token = `tok${stamp}${Math.random().toString(36).slice(2, 10)}`
  const { error } = await db.from('invites').insert({
    token,
    community_id: communityId,
    created_by: owner.id,
    max_uses: 1,
    ...overrides,
  })
  if (error) throw new Error(`invite: ${error.message}`)
  return token
}

async function signedInClient(user) {
  const client = anon()
  const { error } = await client.auth.signInWithPassword({
    email: user.email,
    password: user.password,
  })
  if (error) throw new Error(`signIn(${user.email}): ${error.message}`)
  return client
}

async function cleanup() {
  for (const id of made.communities) await db.from('communities').delete().eq('id', id)
  for (const id of made.users) await db.auth.admin.deleteUser(id)
  // The notes checks make a test user a super admin for two queries. If the run
  // died in between, that row would outlive it — so clear it unconditionally.
  await db.from('app_admins').delete().like('email', 'rlscheck.%@bhais-adda.test')
}

try {
  console.log(`Supabase: ${url}\n`)

  const alice = await makeUser('alice')
  const bob = await makeUser('bob')
  const carol = await makeUser('carol')
  const dave = await makeUser('dave')
  const erin = await makeUser('erin')

  const addaA = await makeCommunity('AddaA', alice)
  const addaB = await makeCommunity('AddaB', bob)

  // Something in Bob's community that Alice must never see.
  await db.from('events').insert({
    community_id: addaB.id,
    author_id: bob.id,
    kind: 'movie',
    title: 'Secret movie plan',
    starts_on: new Date().toISOString().slice(0, 10),
  })
  const bobsInvite = await makeInvite(addaB.id, bob)

  // Erin is an ordinary member of Bob's community — the realistic attacker for
  // privilege escalation, since she legitimately has rows to try to edit.
  await db.from('memberships').insert({ community_id: addaB.id, user_id: erin.id, role: 'member' })

  const asAlice = await signedInClient(alice)

  console.log('Cross-community reads (Alice is only in AddaA):')

  const comms = await asAlice.from('communities').select('id, slug')
  check(
    'sees only her own community',
    comms.data?.length === 1 && comms.data[0].id === addaA.id,
    `got ${comms.data?.length ?? 0} rows`
  )

  const profiles = await asAlice.from('profiles').select('id')
  check(
    "cannot read a stranger's profile",
    !(profiles.data ?? []).some((p) => p.id === bob.id),
    `got ${profiles.data?.length ?? 0} rows`
  )

  const events = await asAlice.from('events').select('id, title')
  check(
    "cannot read another community's events",
    (events.data ?? []).length === 0,
    `got ${events.data?.length ?? 0} rows`
  )

  const invites = await asAlice.from('invites').select('token')
  check(
    'cannot read any invite token',
    (invites.data ?? []).length === 0,
    `got ${invites.data?.length ?? 0} rows`
  )

  const members = await asAlice.from('community_members').select('user_id')
  check(
    'member view leaks nobody from other communities',
    (members.data ?? []).every((m) => m.user_id === alice.id),
    `got ${members.data?.length ?? 0} rows`
  )

  console.log('\nThe gate (membership must be unforgeable):')

  const selfJoin = await asAlice
    .from('memberships')
    .insert({ community_id: addaB.id, user_id: alice.id, role: 'member' })
  check('cannot insert her own membership', Boolean(selfJoin.error), 'insert succeeded')

  // An RLS-blocked UPDATE is a filter, not an error: PostgREST reports success
  // having matched zero rows. So the only honest assertion is to read the row
  // back with the service role and check nothing actually moved.
  async function roleOf(communityId, userId) {
    const { data } = await db
      .from('memberships')
      .select('role')
      .eq('community_id', communityId)
      .eq('user_id', userId)
      .maybeSingle()
    return data?.role ?? null
  }

  await asAlice
    .from('memberships')
    .update({ role: 'member' })
    .eq('community_id', addaB.id)
    .eq('user_id', bob.id)
  check(
    "a non-member cannot demote another community's leader",
    (await roleOf(addaB.id, bob.id)) === 'leader',
    `bob is now ${await roleOf(addaB.id, bob.id)}`
  )

  const asErin = await signedInClient(erin)

  await asErin
    .from('memberships')
    .update({ role: 'leader' })
    .eq('community_id', addaB.id)
    .eq('user_id', erin.id)
  check(
    'a plain member cannot promote herself to leader',
    (await roleOf(addaB.id, erin.id)) === 'member',
    `erin is now ${await roleOf(addaB.id, erin.id)}`
  )

  await asErin
    .from('memberships')
    .delete()
    .eq('community_id', addaB.id)
    .eq('user_id', bob.id)
  check(
    'a plain member cannot kick anyone out',
    (await roleOf(addaB.id, bob.id)) === 'leader',
    'bob was removed'
  )

  const erinDeletesEvent = await asErin.from('events').delete().eq('author_id', bob.id)
  const { count: bobsEvents } = await db
    .from('events')
    .select('id', { count: 'exact', head: true })
    .eq('author_id', bob.id)
  check(
    "a plain member cannot delete someone else's plan",
    bobsEvents === 1,
    `${bobsEvents} of bob's events remain${erinDeletesEvent.error ? ' (errored)' : ''}`
  )

  const directRpc = await asAlice.rpc('redeem_invite', { p_token: bobsInvite, p_user: alice.id })
  check('cannot call redeem_invite from the browser', Boolean(directRpc.error), 'rpc succeeded')

  const forgedEvent = await asAlice.from('events').insert({
    community_id: addaB.id,
    author_id: alice.id,
    kind: 'other',
    title: 'should not exist',
    starts_on: new Date().toISOString().slice(0, 10),
  })
  check('cannot post into a community she is not in', Boolean(forgedEvent.error), 'insert succeeded')

  console.log('\nInvite lifecycle (through the service role, like /api/join does):')

  const first = await db.rpc('redeem_invite', { p_token: bobsInvite, p_user: alice.id })
  check('a good invite lets you in', first.data?.ok === true, JSON.stringify(first.data))

  const again = await db.rpc('redeem_invite', { p_token: bobsInvite, p_user: alice.id })
  check(
    're-opening your own link is a silent success',
    again.data?.ok === true && again.data?.already === true,
    JSON.stringify(again.data)
  )

  const singleUse = await makeInvite(addaB.id, bob, { max_uses: 1 })
  const byCarol = await db.rpc('redeem_invite', { p_token: singleUse, p_user: carol.id })
  check('single-use invite works once', byCarol.data?.ok === true, JSON.stringify(byCarol.data))
  const byDave = await db.rpc('redeem_invite', { p_token: singleUse, p_user: dave.id })
  check(
    'single-use invite refuses a second person',
    byDave.data?.ok === false && byDave.data?.reason === 'used_up',
    JSON.stringify(byDave.data)
  )

  const expired = await makeInvite(addaB.id, bob, {
    expires_at: new Date(Date.now() - 60_000).toISOString(),
  })
  const expiredTry = await db.rpc('redeem_invite', { p_token: expired, p_user: dave.id })
  check(
    'expired invite is refused',
    expiredTry.data?.ok === false && expiredTry.data?.reason === 'expired',
    JSON.stringify(expiredTry.data)
  )

  const revoked = await makeInvite(addaB.id, bob, { revoked: true })
  const revokedTry = await db.rpc('redeem_invite', { p_token: revoked, p_user: dave.id })
  check(
    'revoked invite is refused',
    revokedTry.data?.ok === false && revokedTry.data?.reason === 'revoked',
    JSON.stringify(revokedTry.data)
  )

  const nonsense = await db.rpc('redeem_invite', { p_token: 'not-a-real-token', p_user: dave.id })
  check(
    'made-up token is refused',
    nonsense.data?.ok === false && nonsense.data?.reason === 'invalid',
    JSON.stringify(nonsense.data)
  )

  console.log('\nRSVPs (one-time by the database) and feedback:')

  // A future event in Bob's community for RSVP tests.
  const { data: futureEvent } = await db
    .from('events')
    .insert({
      community_id: addaB.id,
      author_id: bob.id,
      kind: 'sport',
      title: 'RSVP target',
      starts_on: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    })
    .select()
    .single()

  const asErin2 = await signedInClient(erin)

  const rsvpSelf = await asErin2
    .from('event_rsvps')
    .insert({ event_id: futureEvent.id, user_id: erin.id })
  check('a member can say they are coming', !rsvpSelf.error, rsvpSelf.error?.message ?? '')

  const rsvpForBob = await asErin2
    .from('event_rsvps')
    .insert({ event_id: futureEvent.id, user_id: bob.id })
  check('cannot RSVP on someone else’s behalf', Boolean(rsvpForBob.error), 'insert succeeded')

  const unRsvp = await asErin2
    .from('event_rsvps')
    .delete()
    .eq('event_id', futureEvent.id)
    .eq('user_id', erin.id)
  const { count: stillThere } = await db
    .from('event_rsvps')
    .select('*', { count: 'exact', head: true })
    .eq('event_id', futureEvent.id)
    .eq('user_id', erin.id)
  check('coming is one-time — cannot be deleted', stillThere === 1,
    unRsvp.error ? '' : 'delete went through')

  const selfGhostEarly = await asErin2
    .from('event_rsvps')
    .update({ ghosted: true })
    .eq('event_id', futureEvent.id)
    .eq('user_id', erin.id)
  const { data: rowAfter } = await db
    .from('event_rsvps')
    .select('ghosted')
    .eq('event_id', futureEvent.id)
    .eq('user_id', erin.id)
    .single()
  check('nobody can mark ghosts before the event day passes', rowAfter?.ghosted === false,
    selfGhostEarly.error ? '' : 'update went through')

  // A past event, RSVP seeded by the service role, then the author marks it.
  const { data: pastEvent } = await db
    .from('events')
    .insert({
      community_id: addaB.id,
      author_id: bob.id,
      kind: 'movie',
      title: 'Ghost target',
      starts_on: new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10),
    })
    .select()
    .single()
  await db.from('event_rsvps').insert({ event_id: pastEvent.id, user_id: erin.id })

  const asBob = await signedInClient(bob)
  await asBob
    .from('event_rsvps')
    .update({ ghosted: true })
    .eq('event_id', pastEvent.id)
    .eq('user_id', erin.id)
  const { data: ghostRow } = await db
    .from('event_rsvps')
    .select('ghosted')
    .eq('event_id', pastEvent.id)
    .eq('user_id', erin.id)
    .single()
  check('the author can mark a no-show after the event', ghostRow?.ghosted === true,
    `ghosted=${ghostRow?.ghosted}`)

  await asErin2
    .from('event_rsvps')
    .update({ ghosted: false })
    .eq('event_id', pastEvent.id)
    .eq('user_id', erin.id)
  const { data: ghostRow2 } = await db
    .from('event_rsvps')
    .select('ghosted')
    .eq('event_id', pastEvent.id)
    .eq('user_id', erin.id)
    .single()
  check('a non-author cannot clear their own ghost mark', ghostRow2?.ghosted === true,
    'update went through')

  const fb = await asErin2
    .from('feedback')
    .insert({ author_id: erin.id, community_id: addaB.id, body: 'rls-check feedback row' })
  check('a member can send feedback', !fb.error, fb.error?.message ?? '')

  const fbAsAlice = await asAlice.from('feedback').select('body')
  check(
    'feedback is invisible to other members',
    (fbAsAlice.data ?? []).every((r) => r.body !== 'rls-check feedback row'),
    `saw ${fbAsAlice.data?.length ?? 0} rows`
  )

  console.log('\nLeadership (one leader, atomic transfers, guarded exits):')

  async function leaderOf(communityId) {
    const { data } = await db
      .from('memberships')
      .select('user_id')
      .eq('community_id', communityId)
      .eq('role', 'leader')
    return (data ?? []).map((r) => r.user_id)
  }

  const grab = await asErin2.rpc('transfer_leadership', {
    p_community: addaB.id,
    p_new_leader: erin.id,
  })
  check(
    'a plain member cannot grab leadership',
    grab.data?.ok !== true && (await leaderOf(addaB.id))[0] === bob.id,
    JSON.stringify(grab.data ?? grab.error?.message)
  )

  const twoLeaders = await db
    .from('memberships')
    .update({ role: 'leader' })
    .eq('community_id', addaB.id)
    .eq('user_id', erin.id)
  check(
    'even the service role cannot create a second leader (unique index)',
    Boolean(twoLeaders.error),
    'second leader row accepted'
  )

  const asBob2 = await signedInClient(bob)
  const guardedLeave = await asBob2.rpc('leave_community', { p_community: addaB.id })
  check(
    'a leader with members cannot just walk out',
    guardedLeave.data?.ok === false && guardedLeave.data?.reason === 'transfer_first',
    JSON.stringify(guardedLeave.data)
  )

  const handover = await asBob2.rpc('transfer_leadership', {
    p_community: addaB.id,
    p_new_leader: erin.id,
    p_leave: false,
  })
  const leadersNow = await leaderOf(addaB.id)
  check(
    'the leader can hand over — atomically, still exactly one leader',
    handover.data?.ok === true && leadersNow.length === 1 && leadersNow[0] === erin.id,
    JSON.stringify({ handover: handover.data, leadersNow })
  )

  console.log('\nNotes (one pad per person, and nobody else — not even a super lead):')

  // Alice is a member of Bob's community by now, and so is Erin: they share a
  // community, which is the only relationship that grants a read anywhere else
  // in this schema. The pad is the one thing it must not grant.
  const erinNote = 'bring the speaker, ask rohit about the cab'
  const wroteOwn = await asErin2.from('notes').upsert({ user_id: erin.id, body: erinNote })
  check('a member can write their own pad', !wroteOwn.error, wroteOwn.error?.message ?? '')

  const aliceReadsNotes = await asAlice.from('notes').select('user_id, body')
  check(
    "a community-mate cannot read your pad",
    !(aliceReadsNotes.data ?? []).some((n) => n.user_id === erin.id),
    `saw ${aliceReadsNotes.data?.length ?? 0} rows`
  )

  const forgedNote = await asAlice.from('notes').insert({ user_id: erin.id, body: 'not yours' })
  check('cannot write a pad for someone else', Boolean(forgedNote.error), 'insert succeeded')

  async function bodyOf(userId) {
    const { data } = await db.from('notes').select('body').eq('user_id', userId).maybeSingle()
    return data?.body ?? null
  }

  await asAlice.from('notes').update({ body: 'overwritten' }).eq('user_id', erin.id)
  check(
    "cannot overwrite someone else's pad",
    (await bodyOf(erin.id)) === erinNote,
    `pad now reads ${JSON.stringify(await bodyOf(erin.id))}`
  )

  await asAlice.from('notes').delete().eq('user_id', erin.id)
  check("cannot delete someone else's pad", (await bodyOf(erin.id)) === erinNote, 'pad was deleted')

  // "One per account" has to be the database's rule, not the app's.
  const second = await db.from('notes').insert({ user_id: erin.id, body: 'a second pad' })
  check(
    'one pad per account, enforced by the primary key',
    Boolean(second.error),
    'a second row was accepted'
  )

  const tooLong = await asErin2
    .from('notes')
    .upsert({ user_id: erin.id, body: 'x'.repeat(4001) })
  check('the length cap is the database\u2019s, not the form\u2019s', Boolean(tooLong.error), 'over-long body accepted')

  // The claim worth testing: super-admin oversight stops at the pad. Alice is a
  // super lead for the length of this check and nothing longer.
  await db.from('app_admins').insert({ email: alice.email })
  const asSuper = await signedInClient(alice)
  const superSees = await asSuper.from('notes').select('user_id')
  const superIsAdmin = await asSuper.from('app_admins').select('email')
  await db.from('app_admins').delete().eq('email', alice.email)
  check(
    'the super lead really is a super lead for this check',
    (superIsAdmin.data ?? []).length > 0,
    'app_admins row not visible, so the next check proves nothing'
  )
  check(
    "a super lead cannot read anyone else's pad",
    !(superSees.data ?? []).some((n) => n.user_id === erin.id),
    `saw ${superSees.data?.length ?? 0} rows`
  )

  console.log('\nChat (member-only, live, and a leader can moderate):')

  // By now Erin has been handed leadership of addaB and Bob is a plain member
  // there (see the leadership section above) — the roles this section needs
  // for exactly the reverse of who could do what before the handover. Dave
  // never successfully joined anything (every invite he tried was already
  // used, expired or revoked), so he is a clean outsider to test against.
  const asDave = await signedInClient(dave)

  const bobPosts = await asBob2
    .from('messages')
    .insert({ community_id: addaB.id, author_id: bob.id, body: 'evening, who is in' })
  check('a member can post in their own community\u2019s chat', !bobPosts.error, bobPosts.error?.message ?? '')

  const daveReads = await asDave.from('messages').select('id').eq('community_id', addaB.id)
  check(
    "an outsider cannot read a community's chat",
    (daveReads.data ?? []).length === 0,
    `saw ${daveReads.data?.length ?? 0} rows`
  )

  const daveWrites = await asDave
    .from('messages')
    .insert({ community_id: addaB.id, author_id: dave.id, body: 'sneaking in' })
  check("an outsider cannot post into a community's chat", Boolean(daveWrites.error), 'insert succeeded')

  const spoofed = await asDave
    .from('messages')
    .insert({ community_id: addaB.id, author_id: bob.id, body: 'pretending to be bob' })
  check('cannot post as someone else (author_id spoof)', Boolean(spoofed.error), 'insert succeeded')

  async function messageCount(body) {
    const { count } = await db
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .eq('community_id', addaB.id)
      .eq('body', body)
    return count ?? 0
  }

  const erinDeletesBob = await asErin2.from('messages').delete().eq('community_id', addaB.id).eq('body', 'evening, who is in')
  check(
    "the leader can remove another member's message",
    (await messageCount('evening, who is in')) === 0,
    erinDeletesBob.error ? erinDeletesBob.error.message : 'row still there'
  )

  const erinPosts = await asErin2
    .from('messages')
    .insert({ community_id: addaB.id, author_id: erin.id, body: 'cleaned that up' })
  check('the leader can post too', !erinPosts.error, erinPosts.error?.message ?? '')

  await asBob2.from('messages').delete().eq('community_id', addaB.id).eq('body', 'cleaned that up')
  check(
    "a plain member cannot remove the leader's message",
    (await messageCount('cleaned that up')) === 1,
    'row was deleted'
  )

  console.log('\nAfter joining, Bob’s community becomes visible (the happy path still works):')
  const afterJoin = await asAlice.from('events').select('id, title')
  check(
    'a real member can read the board',
    (afterJoin.data ?? []).some((e) => e.title === 'Secret movie plan'),
    `got ${afterJoin.data?.length ?? 0} rows`
  )
} catch (err) {
  console.error(`\nAborted: ${err.message}`)
  failures.push(`crashed: ${err.message}`)
} finally {
  await cleanup()
}

console.log(`\n${passed} passed, ${failures.length} failed`)
if (failures.length > 0) {
  console.log('Failures:')
  for (const f of failures) console.log(`  - ${f}`)
  process.exit(1)
}
console.log('RLS and the invite gate hold.')
