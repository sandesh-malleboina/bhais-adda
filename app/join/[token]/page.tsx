'use client'
import { useCallback, useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { signInWithGoogle, supabase } from '@/lib/supabase/browser'
import { useSession } from '@/lib/hooks'
import { FullPage, Spinner } from '@/components/Spinner'

type Preview =
  | { valid: true; community: string; slug: string; inviter: string | null }
  | { valid: false; reason: string }

const REASONS: Record<string, string> = {
  invalid: 'This link doesn’t exist. Ask for a fresh one.',
  expired: 'This link has expired. Ask for a fresh one.',
  revoked: 'This link was cancelled by the leader.',
  used_up: 'This link has already been used. Ask for a fresh one.',
  not_configured: 'The app isn’t configured yet. Tell whoever set it up.',
  server_error: 'Something broke on our side. Try again in a minute.',
}

export default function JoinPage() {
  const params = useParams<{ token: string }>()
  const token = params?.token ?? ''
  const router = useRouter()
  const { user, loading: sessionLoading } = useSession()

  const [preview, setPreview] = useState<Preview | null>(null)
  const [joining, setJoining] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    let alive = true
    void fetch(`/api/invite/${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((data: Preview) => {
        if (alive) setPreview(data)
      })
      .catch(() => {
        if (alive) setPreview({ valid: false, reason: 'server_error' })
      })
    return () => {
      alive = false
    }
  }, [token])

  const redeem = useCallback(async () => {
    setJoining(true)
    setFailure(null)
    const { data: sessionData } = await supabase.auth.getSession()
    const accessToken = sessionData.session?.access_token
    if (!accessToken) {
      setJoining(false)
      setFailure('not_signed_in')
      return
    }

    const res = await fetch('/api/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ token }),
    })
    const body = await res.json().catch(() => ({ ok: false, reason: 'server_error' }))

    if (!body?.ok) {
      setJoining(false)
      setFailure(body?.reason ?? 'server_error')
      return
    }

    // Straight to onboarding if there is no profile yet, otherwise to the board.
    const { data: profile } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', sessionData.session!.user.id)
      .maybeSingle()

    router.replace(profile ? `/c/${body.slug}` : '/me?onboarding=1')
  }, [token, router])

  // Signed in and the link looks good — redeem without making them click twice.
  useEffect(() => {
    if (sessionLoading || !user || !preview?.valid || joining || failure) return
    void redeem()
  }, [sessionLoading, user, preview, joining, failure, redeem])

  if (!preview) return <FullPage label="Checking your invite…" />

  if (!preview.valid) {
    return (
      <Frame emoji="🙈" title="That invite won’t work">
        <p className="text-sm text-muted">{REASONS[preview.reason] ?? REASONS.invalid}</p>
      </Frame>
    )
  }

  if (failure) {
    return (
      <Frame emoji="😕" title="Couldn’t get you in">
        <p className="text-sm text-muted">{REASONS[failure] ?? REASONS.server_error}</p>
        <button
          onClick={() => {
            setFailure(null)
            void redeem()
          }}
          className="mt-4 rounded-full border border-line px-4 py-2 text-sm hover:bg-paper"
        >
          Try again
        </button>
      </Frame>
    )
  }

  if (joining || (user && !sessionLoading)) {
    return (
      <Frame emoji="🏍️" title={`Joining ${preview.community}…`}>
        <Spinner />
      </Frame>
    )
  }

  return (
    <Frame emoji="🏍️" title={`You’re invited to ${preview.community}`}>
      <p className="text-sm text-muted">
        {preview.inviter ? `${preview.inviter} invited you.` : 'A leader invited you.'} Sign in with
        Google and you&apos;re in — this link is the only door.
      </p>
      <button
        onClick={() => void signInWithGoogle(`/join/${token}`)}
        className="mt-6 w-full rounded-full bg-accent px-4 py-3 font-medium text-white hover:opacity-90"
      >
        Continue with Google
      </button>
      <p className="mt-4 text-xs text-muted">
        We only ever store your name, your picture, the pin you drop and an optional one-line status.
      </p>
    </Frame>
  )
}

function Frame({
  emoji,
  title,
  children,
}: {
  emoji: string
  title: string
  children: React.ReactNode
}) {
  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <div className="w-full max-w-sm text-center">
        <div className="text-5xl">{emoji}</div>
        <h1 className="mt-4 text-xl font-semibold tracking-tight">{title}</h1>
        <div className="mt-3 grid place-items-center gap-2">{children}</div>
      </div>
    </div>
  )
}
