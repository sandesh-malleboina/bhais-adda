'use client'
import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase/browser'
import type { MyCommunity, Profile } from './types'

export function useSession() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return
      setSession(data.session)
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => {
      alive = false
      data.subscription.unsubscribe()
    }
  }, [])

  return { session, user: session?.user ?? null, loading }
}

export function useProfile(userId?: string | null) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!userId) {
      setProfile(null)
      setLoading(false)
      return
    }
    // try/finally, so a thrown error can never leave the app on a spinner.
    try {
      const { data, error: err } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle()
      setError(err ? err.message : null)
      setProfile((data as Profile | null) ?? null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your profile')
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    setLoading(true)
    void reload()
  }, [reload])

  return { profile, loading, error, reload }
}

export function useMyCommunities(userId?: string | null) {
  const [communities, setCommunities] = useState<MyCommunity[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!userId) {
      setCommunities([])
      setLoading(false)
      return
    }
    try {
      const { data, error: err } = await supabase
        .from('memberships')
        .select('role, communities!inner(*)')
        .eq('user_id', userId)

      setError(err ? err.message : null)
      const rows = (data ?? []) as unknown as {
        role: 'leader' | 'member'
        communities: MyCommunity
      }[]
      setCommunities(
        rows
          .map((r) => ({ ...r.communities, role: r.role }))
          .sort((a, b) => a.name.localeCompare(b.name))
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your communities')
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    setLoading(true)
    void reload()
  }, [reload])

  return { communities, loading, error, reload }
}

/**
 * True when the signed-in email sits in app_admins. RLS only ever returns your
 * own row, so a single row back means "yes".
 *
 * The `loading` flag matters: without it, callers read the initial `false` as
 * "not an admin" and slam a locked door in front of a real admin for as long as
 * the round trip takes.
 */
export function useIsAdmin(userId?: string | null) {
  const [isAdmin, setIsAdmin] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!userId) {
      setIsAdmin(false)
      setLoading(false)
      return
    }
    let alive = true
    setLoading(true)
    void supabase
      .from('app_admins')
      .select('email')
      .limit(1)
      .then(({ data }) => {
        if (!alive) return
        setIsAdmin((data?.length ?? 0) > 0)
        setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [userId])

  return { isAdmin, loading }
}

const LAST_COMMUNITY_KEY = 'adda.lastCommunity'

export function rememberCommunity(slug: string) {
  try {
    window.localStorage.setItem(LAST_COMMUNITY_KEY, slug)
  } catch {
    /* private browsing — not worth surfacing */
  }
}

export function recallCommunity(): string | null {
  try {
    return window.localStorage.getItem(LAST_COMMUNITY_KEY)
  } catch {
    return null
  }
}
