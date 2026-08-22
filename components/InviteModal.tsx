'use client'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/browser'
import { inviteToken } from '@/lib/geo'
import type { Invite, MyCommunity } from '@/lib/types'
import { Spinner } from './Spinner'

export default function InviteModal({
  community,
  meId,
  onClose,
}: {
  community: MyCommunity
  meId: string
  onClose: () => void
}) {
  const [invites, setInvites] = useState<Invite[]>([])
  const [loading, setLoading] = useState(true)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [justCopied, setJustCopied] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('invites')
      .select('*')
      .eq('community_id', community.id)
      .order('created_at', { ascending: false })
      .limit(30)
    if (err) setError(err.message)
    setInvites((data as Invite[]) ?? [])
    setLoading(false)
  }, [community.id])

  useEffect(() => {
    void load()
  }, [load])

  async function createInvite() {
    setBusy(true)
    setError(null)
    const token = inviteToken()
    const { error: err } = await supabase.from('invites').insert({
      token,
      community_id: community.id,
      created_by: meId,
      note: note.trim() || null,
      max_uses: 1,
    })
    setBusy(false)
    if (err) {
      setError(err.message)
      return
    }
    setNote('')
    await load()
    await copy(token)
  }

  async function copy(token: string) {
    const link = `${window.location.origin}/join/${token}`
    try {
      await navigator.clipboard.writeText(link)
      setJustCopied(token)
      setTimeout(() => setJustCopied(null), 1800)
    } catch {
      /* fall back to the visible link text */
    }
  }

  async function revoke(token: string) {
    await supabase.from('invites').update({ revoked: true }).eq('token', token)
    await load()
  }

  function statusOf(invite: Invite): string {
    if (invite.revoked) return 'revoked'
    if (new Date(invite.expires_at) < new Date()) return 'expired'
    if (invite.uses >= invite.max_uses) return 'used'
    return 'live'
  }

  return (
    <div
      className="fixed inset-0 z-[900] grid place-items-end sm:place-items-center bg-ink/40 p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="animate-sheet max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-2xl sm:rounded-card border border-line bg-surface p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">pull someone into {community.name}</h2>
            <p className="mt-1 text-xs text-muted">
              One link, one person, valid 7 days. There is no other way in.
            </p>
          </div>
          <button onClick={onClose} className="rounded-full px-2 py-1 text-muted hover:bg-paper">
            ✕
          </button>
        </div>

        <div className="mt-4 flex gap-2">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Who is it for? (only you see this)"
            className="flex-1 rounded-full border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
          />
          <button
            onClick={createInvite}
            disabled={busy}
            className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {busy ? '…' : 'make the link'}
          </button>
        </div>

        {error ? <p className="mt-3 text-xs text-down">{error}</p> : null}

        <div className="mt-5 space-y-2">
          {loading ? <Spinner label="Loading invites…" /> : null}
          {!loading && invites.length === 0 ? (
            <p className="text-sm text-muted">No invites yet. Create one above.</p>
          ) : null}
          {invites.map((invite) => {
            const status = statusOf(invite)
            return (
              <div
                key={invite.token}
                className="rounded-lg border border-line px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{invite.note || 'Unnamed invite'}</span>
                  <span
                    className={
                      status === 'live' ? 'text-up' : status === 'used' ? 'text-muted' : 'text-down'
                    }
                  >
                    {status}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-muted">
                  {status === 'live'
                    ? `dies ${new Date(invite.expires_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
                    : status === 'used'
                      ? 'someone used it'
                      : status}
                </div>
                {status === 'live' ? (
                  <div className="mt-2 flex gap-2">
                    <button
                      onClick={() => copy(invite.token)}
                      className="rounded-full bg-accent-soft px-3 py-1 font-medium text-accent"
                    >
                      {justCopied === invite.token ? 'Link copied' : 'Copy link'}
                    </button>
                    <button
                      onClick={() => revoke(invite.token)}
                      className="rounded-full border border-line px-3 py-1 text-muted hover:text-ink"
                    >
                      Revoke
                    </button>
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
