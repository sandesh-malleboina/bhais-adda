'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { isConfigured, signInWithGoogle, supabase } from '@/lib/supabase/browser'
import Landing from '@/components/Landing'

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
    <Landing isConfigured={isConfigured} busy={busy} error={error} onSignIn={() => void go()} />
  )
}
