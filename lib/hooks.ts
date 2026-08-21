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

  const reload = useCallback(async () => {
    if (!userId) {
      setProfile(null)
      setLoading(false)
      return
    }
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    setProfile((data as Profile | null) ?? null)
    setLoading(false)
  }, [userId])

  useEffect(() => {
    setLoading(true)
    void reload()
  }, [reload])

  return { profile, loading, reload }
}

export function useMyCommunities(userId?: string | null) {
  const [communities, setCommunities] = useState<MyCommunity[]>([])
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    if (!userId) {
      setCommunities([])
      setLoading(false)
      return
    }
    const { data } = await supabase
      .from('memberships')
      .select('role, communities!inner(*)')
      .eq('user_id', userId)

    const rows = (data ?? []) as unknown as { role: 'leader' | 'member'; communities: MyCommunity }[]
    setCommunities(
      rows
        .map((r) => ({ ...r.communities, role: r.role }))
        .sort((a, b) => a.name.localeCompare(b.name))
    )
    setLoading(false)
  }, [userId])

  useEffect(() => {
    setLoading(true)
    void reload()
  }, [reload])

  return { communities, loading, reload }
}

/** True when the signed-in email sits in app_admins. RLS only ever returns your own row. */
export function useIsAdmin(userId?: string | null) {
  const [isAdmin, setIsAdmin] = useState(false)
  useEffect(() => {
    if (!userId) {
      setIsAdmin(false)
      return
    }
    void supabase
      .from('app_admins')
      .select('email')
      .limit(1)
      .then(({ data }) => setIsAdmin((data?.length ?? 0) > 0))
  }, [userId])
  return isAdmin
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
