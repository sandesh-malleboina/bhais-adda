#!/usr/bin/env node
// Puts SUPER_ADMIN_EMAILS into app_admins. Those emails can create communities.
import { admin, loadEnv, need } from './_env.mjs'

loadEnv()
const emails = need('SUPER_ADMIN_EMAILS')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean)

const db = admin()
const { error } = await db.from('app_admins').upsert(emails.map((email) => ({ email })))
if (error) {
  console.error('Failed:', error.message)
  process.exit(1)
}
console.log(`Super admins: ${emails.join(', ')}`)
