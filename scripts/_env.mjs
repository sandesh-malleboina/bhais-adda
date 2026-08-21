import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

export function loadEnv(file = '.env.local') {
  try {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/)
      if (!match) continue
      const value = match[2].trim().replace(/^["']|["']$/g, '')
      if (!process.env[match[1]]) process.env[match[1]] = value
    }
  } catch {
    /* no .env.local — rely on the real environment */
  }
}

export function need(name) {
  const value = process.env[name]
  if (!value) {
    console.error(`Missing ${name}. Put it in .env.local (see .env.example).`)
    process.exit(1)
  }
  return value
}

export function admin() {
  loadEnv()
  return createClient(need('NEXT_PUBLIC_SUPABASE_URL'), need('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export function anon() {
  loadEnv()
  return createClient(need('NEXT_PUBLIC_SUPABASE_URL'), need('NEXT_PUBLIC_SUPABASE_ANON_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
