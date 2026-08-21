import 'server-only'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Service-role client. Bypasses every RLS policy, so it lives only in route
 * handlers and never reaches the browser bundle.
 */
export function adminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('Supabase is not configured: set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

/** Resolves the caller from an `Authorization: Bearer <access_token>` header. */
export async function userFromRequest(req: Request) {
  const header = req.headers.get('authorization') || ''
  const jwt = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
  if (!jwt) return null
  const { data, error } = await adminClient().auth.getUser(jwt)
  if (error) return null
  return data.user
}
