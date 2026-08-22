import { admin } from './_env.mjs'
const db = admin()

const { data: admins } = await db.from('app_admins').select('email')
console.log('app_admins:', admins?.map(a => a.email).join(', ') || '(none)')

const { data: comms } = await db.from('communities').select('id, name, slug, created_at').order('created_at')
console.log('\ncommunities:')
for (const c of comms ?? []) {
  const { count } = await db.from('memberships').select('*', { count: 'exact', head: true }).eq('community_id', c.id)
  console.log(`  ${c.slug.padEnd(18)} "${c.name}"  members=${count}  id=${c.id}`)
}

const { data: list } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 })
const target = list?.users?.find(u => u.email?.toLowerCase() === 'owner@example.com')
console.log('\nowner@example.com exists as auth user:', target ? `YES (${target.id})` : 'NO')
console.log('total auth users:', list?.users?.length)
console.log('real (non-demo) emails:', list?.users?.map(u => u.email).filter(e => !e?.includes('@bhais-adda.test')).join(', '))
