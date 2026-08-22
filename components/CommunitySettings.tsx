'use client'
import dynamic from 'next/dynamic'
import { useState } from 'react'
import { supabase } from '@/lib/supabase/browser'
import type { MyCommunity } from '@/lib/types'
import { Spinner } from './Spinner'

/**
 * A leader can already edit their own community — communities_update_leader has
 * allowed it all along — but the only screen that ever exposed it was /admin,
 * which is gated on being a super admin. So the permission existed with no way
 * to reach it.
 *
 * This is that missing screen, scoped to one community and reachable by whoever
 * leads it. Deliberately not a copy of /admin: no creating communities, no
 * other communities, no feature-request inbox. Just the two things a leader
 * owns — what this place is called, and where its map opens.
 */
const PinPicker = dynamic(() => import('./PinPicker'), {
  ssr: false,
  loading: () => (
    <div className="grid h-64 place-items-center rounded-card border border-line bg-paper">
      <Spinner />
    </div>
  ),
})

export default function CommunitySettings({
  community,
  onSaved,
  onClose,
}: {
  community: MyCommunity
  onSaved: () => Promise<void>
  onClose: () => void
}) {
  const [name, setName] = useState(community.name)
  const [lat, setLat] = useState<number | null>(community.center_lat)
  const [lng, setLng] = useState<number | null>(community.center_lng)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const dirty =
    name.trim() !== community.name ||
    lat !== community.center_lat ||
    lng !== community.center_lng

  async function save() {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('It needs a name.')
      return
    }
    setBusy(true)
    setError(null)
    // The slug is left alone on purpose: it is in every invite link already
    // sent and in every URL anyone has bookmarked.
    const { error: err } = await supabase
      .from('communities')
      .update({
        name: trimmed,
        center_lat: lat ?? community.center_lat,
        center_lng: lng ?? community.center_lng,
      })
      .eq('id', community.id)
    setBusy(false)
    if (err) {
      setError(err.message)
      return
    }
    setSaved(true)
    await onSaved()
  }

  return (
    <div
      className="fixed inset-0 z-[900] grid place-items-end bg-ink/40 p-0 sm:place-items-center sm:p-6"
      onClick={onClose}
    >
      <div
        className="animate-sheet max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 sm:rounded-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">community settings</h2>
            <p className="mt-1 text-xs text-muted">
              Only you and a super lead can change these.
            </p>
          </div>
          <button onClick={onClose} className="rounded-full px-2 py-1 text-muted hover:bg-paper">
            ✕
          </button>
        </div>

        <label className="mt-4 block">
          <span className="text-sm">Name</span>
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setSaved(false)
            }}
            className="mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
          />
        </label>
        <p className="mt-1 text-xs text-muted">
          The link stays <span className="font-mono">/c/{community.slug}</span> — invites already
          sent keep working.
        </p>

        <p className="mt-4 text-sm">Where the map opens</p>
        <p className="mb-2 text-xs text-muted">
          Only used before anyone drops a pin — after that the map frames itself around everyone.
        </p>
        <PinPicker
          lat={lat}
          lng={lng}
          fallbackCenter={[community.center_lat, community.center_lng]}
          onChange={(a, b) => {
            setLat(a)
            setLng(b)
            setSaved(false)
          }}
        />

        {error ? <p className="mt-3 text-xs text-down">{error}</p> : null}

        <div className="mt-4 flex items-center gap-3">
          <button
            onClick={() => void save()}
            disabled={busy || !dirty}
            className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {busy ? 'saving…' : 'save'}
          </button>
          {saved && !dirty ? <span className="text-xs text-up">saved</span> : null}
          <button onClick={onClose} className="ml-auto text-sm text-muted hover:text-ink">
            nvm
          </button>
        </div>
      </div>
    </div>
  )
}
