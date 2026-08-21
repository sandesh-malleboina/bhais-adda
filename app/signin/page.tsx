'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { isConfigured, signInWithGoogle, supabase } from '@/lib/supabase/browser'

export default function SignInPage() {
  const router = useRouter()
  const [next, setNext] = useState('/')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setNext(params.get('next') || '/')
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) router.replace(params.get('next') || '/')
    })
  }, [router])

  async function go() {
    setBusy(true)
    setError(null)
    const { error: err } = await signInWithGoogle(next)
    if (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <div className="w-full max-w-sm text-center">
        <div className="text-6xl">🚲</div>
        <h1 className="mt-4 text-3xl font-extrabold uppercase tracking-widest">Where to ?</h1>
        <p className="mt-2 text-sm text-muted">
          A private map of where the bhais stay, and what we&apos;re planning next.
        </p>

        {isConfigured ? (
          <>
            <button
              onClick={go}
              disabled={busy}
              className="mt-8 w-full rounded-full bg-accent px-4 py-3 font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {busy ? 'Taking you to Google…' : 'Continue with Google'}
            </button>
            {error ? <p className="mt-3 text-xs text-down">{error}</p> : null}
            <p className="mt-6 text-xs text-muted">
              Signing in is not joining. You still need an invite link from a community leader — there
              is no sign-up here.
            </p>
            <p className="mt-6 flex justify-center gap-4 text-xs text-muted">
              <a href="/privacy" className="hover:text-ink">Privacy</a>
              <a href="/terms" className="hover:text-ink">Terms</a>
            </p>
            <p className="mt-4 text-xs text-muted/80">made by ~simham ❤️</p>
          </>
        ) : (
          <p className="mt-8 rounded-card border border-line bg-surface p-4 text-sm text-muted">
            Supabase isn&apos;t configured yet. Fill in <code>.env.local</code> and restart the dev
            server — see “Setup checklist” in SPEC.md.
          </p>
        )}
      </div>
    </div>
  )
}
