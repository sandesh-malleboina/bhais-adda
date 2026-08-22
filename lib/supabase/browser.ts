'use client'
import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

/** False until .env.local is filled in — the UI shows a setup banner instead of crashing. */
export const isConfigured = Boolean(url && anon)

export const supabase = createClient(url || 'http://127.0.0.1:54321', anon || 'anon-key-not-set', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
  },
})

export function siteUrl(): string {
  if (typeof window !== 'undefined') return window.location.origin
  return process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
}

export async function signInWithGoogle(next: string = '/') {
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${siteUrl()}/auth/callback?next=${encodeURIComponent(next)}`,
      // Without this Google silently reuses whichever account the browser
      // happens to be signed into. Anyone with a work and a personal account
      // then lands in the wrong one with no hint that a choice existed — and
      // since the account is the identity here, that quietly puts them in the
      // wrong adda, or in none. Always ask.
      queryParams: { prompt: 'select_account' },
    },
  })
}
