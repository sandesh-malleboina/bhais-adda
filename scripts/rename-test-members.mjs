#!/usr/bin/env node
/**
 * One-off: rename the fourteen `demo.*@bhais-adda.test` seed members created by
 * `seed-adda.mjs` to test1..test14, in original seed order — so they read as
 * unmistakably fake next to the real friends who joined Bengaluru Gng (test)
 * starting 2026-08-25. Not folded into the seed script itself: this community
 * wasn't created by re-running it, so there's nothing to re-seed against.
 *
 * Safe to run twice — matches by email, so a second run just re-applies the
 * same names.
 */
import { admin } from './_env.mjs'

const db = admin()

// Original seed order from seed-adda.mjs's PEOPLE array.
const ORDER = [
  'rahul.menon', 'sneha.iyer', 'arjun.nair', 'divya.rao', 'karthik.shetty',
  'meera.krishnan', 'vikram.desai', 'ananya.pillai', 'rohan.gupta', 'nisha.verma',
  'aditya.kulkarni', 'pooja.bhat', 'tejas.rao', 'kavya.suresh',
]

const { data: users, error } = await db.auth.admin.listUsers({ perPage: 200 })
if (error) {
  console.error(error.message)
  process.exit(1)
}

let renamed = 0
for (const [i, slug] of ORDER.entries()) {
  const email = `demo.${slug}@bhais-adda.test`
  const user = users.users.find((u) => u.email === email)
  if (!user) {
    console.log(`skip  ${email} — not found`)
    continue
  }
  const name = `test${i + 1}`
  const { error: updateErr } = await db.from('profiles').update({ display_name: name }).eq('id', user.id)
  if (updateErr) {
    console.log(`FAIL  ${email} → ${name}: ${updateErr.message}`)
    continue
  }
  console.log(`ok    ${email} → ${name}`)
  renamed++
}
console.log(`\n${renamed} of ${ORDER.length} renamed.`)
