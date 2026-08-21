'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase/browser'
import { FullPage } from '@/components/Spinner'

/**
 * Google sends the browser back here. supabase-js exchanges the PKCE code on
 * load, so all this page does is wait for the session to appear and then move on.
 */
export default function AuthCallbackPage() {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const next = params.get('next') || '/'
    const oauthError = params.get('error_description') || params.get('error')
    if (oauthError) {
      setError(oauthError)
      return
    }

    let cancelled = false
    let attempts = 0

    const check = async () => {
      if (cancelled) return
      const { data } = await supabase.auth.getSession()
      if (data.session) {
        router.replace(next)
        return
      }
      if (++attempts > 30) {
        router.replace(`/signin?next=${encodeURIComponent(next)}`)
        return
      }
      setTimeout(check, 200)
    }
    void check()

    return () => {
      cancelled = true
    }
  }, [router])

  if (error) {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="text-lg font-semibold">Google sign-in didn&apos;t complete</h1>
        <p className="mt-2 text-sm text-muted">{error}</p>
        <a href="/signin" className="mt-6 inline-block text-sm text-accent underline">
          Try again
        </a>
      </div>
    )
  }

  return <FullPage label="Signing you in…" />
}
