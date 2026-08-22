'use client'
import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase/browser'
import type { Community, MyCommunity, Profile } from './types'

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

/**
 * The loading flags in these hooks are DERIVED from "which user does the
 * current data belong to", never set as a separate boolean. With a separate
 * flag there is one render, right after the session arrives, where loading is
 * still false from the no-user pass while the data is still null — and
 * AppShell's redirect effect reads exactly that combination and bounces every
 * navigation back to /me. That was a real, shipped bug; do not "simplify" this
 * back to a plain useState(loading).
 */
export function useProfile(userId?: string | null) {
  const key = userId ?? null
  const [state, setState] = useState<{
    forUser: string | null | undefined
    profile: Profile | null
    error: string | null
  }>({ forUser: undefined, profile: null, error: null })

  const reload = useCallback(async () => {
    if (!key) {
      setState({ forUser: null, profile: null, error: null })
      return
    }
    try {
      const { data, error: err } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', key)
        .maybeSingle()
      setState({
        forUser: key,
        profile: (data as Profile | null) ?? null,
        error: err ? err.message : null,
      })
    } catch (err) {
      setState({
        forUser: key,
        profile: null,
        error: err instanceof Error ? err.message : 'Could not load your profile',
      })
    }
  }, [key])

  useEffect(() => {
    void reload()
  }, [reload])

  return {
    profile: state.forUser === key ? state.profile : null,
    loading: state.forUser !== key,
    error: state.forUser === key ? state.error : null,
    reload,
  }
}

/**
 * Communities this user should see in the picker.
 *
 * A plain member sees the ones they belong to. A super admin sees every
 * community, whether or not they belong — otherwise handing leadership to
 * someone else made the community vanish from the person who created it, which
 * is exactly the bug this argument exists to fix. `communities_read` already
 * permits the wider read for admins; the old query just never asked for it,
 * because it started from the memberships table filtered to one user.
 */
export function useMyCommunities(userId?: string | null, isAdmin = false) {
  const key = userId ?? null
  const [state, setState] = useState<{
    forUser: string | null | undefined
    communities: MyCommunity[]
    error: string | null
  }>({ forUser: undefined, communities: [], error: null })

  const reload = useCallback(async () => {
    if (!key) {
      setState({ forUser: null, communities: [], error: null })
      return
    }
    try {
      const { data, error: err } = await supabase
        .from('memberships')
        .select('role, communities!inner(*)')
        .eq('user_id', key)

      const rows = (data ?? []) as unknown as {
        role: 'leader' | 'member'
        communities: Community
      }[]
      const mine = new Map<string, MyCommunity>(
        rows.map((r) => [r.communities.id, { ...r.communities, role: r.role }])
      )

      // Super admins also get everything else, marked role: null so the UI can
      // tell "I run this place" apart from "I am a member here".
      let adminError: string | null = null
      if (isAdmin) {
        const { data: all, error: allErr } = await supabase.from('communities').select('*')
        adminError = allErr ? allErr.message : null
        for (const c of (all ?? []) as Community[]) {
          if (!mine.has(c.id)) mine.set(c.id, { ...c, role: null })
        }
      }

      setState({
        forUser: key,
        communities: [...mine.values()].sort((a, b) => a.name.localeCompare(b.name)),
        error: err ? err.message : adminError,
      })
    } catch (err) {
      setState({
        forUser: key,
        communities: [],
        error: err instanceof Error ? err.message : 'Could not load your communities',
      })
    }
  }, [key, isAdmin])

  useEffect(() => {
    void reload()
  }, [reload])

  return {
    communities: state.forUser === key ? state.communities : [],
    loading: state.forUser !== key,
    error: state.forUser === key ? state.error : null,
    reload,
  }
}

/** True when the signed-in email sits in app_admins. RLS only ever returns your own row. */
export function useIsAdmin(userId?: string | null) {
  const key = userId ?? null
  // Same derived-loading pattern as useProfile — see the comment there.
  const [state, setState] = useState<{ forUser: string | null | undefined; isAdmin: boolean }>({
    forUser: undefined,
    isAdmin: false,
  })

  useEffect(() => {
    if (!key) {
      setState({ forUser: null, isAdmin: false })
      return
    }
    let alive = true
    void supabase
      .from('app_admins')
      .select('email')
      .limit(1)
      .then(({ data }) => {
        if (alive) setState({ forUser: key, isAdmin: (data?.length ?? 0) > 0 })
      })
    return () => {
      alive = false
    }
  }, [key])

  return {
    isAdmin: state.forUser === key ? state.isAdmin : false,
    loading: state.forUser !== key,
  }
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

/** Silently refetch when the user comes back to the tab/app — no stale plans. */
export function useRefetchOnFocus(refetch: () => void) {
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') refetch()
    }
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refetch])
}
