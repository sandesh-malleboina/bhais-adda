'use client'
import { useRef, useState } from 'react'
import { supabase } from '@/lib/supabase/browser'
import { Avatar } from './AppShell'

/**
 * Squares and shrinks the picture to 256px in the browser before upload — a
 * 4 MB phone photo becomes roughly 25 KB, which is what keeps us inside the
 * Supabase free storage tier and makes the map load fast.
 */
async function toSquareJpeg(file: File, size = 256): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  const side = Math.min(bitmap.width, bitmap.height)
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    size,
    size
  )
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Encode failed'))), 'image/jpeg', 0.85)
  )
}

export default function AvatarUpload({
  userId,
  displayName,
  avatarUrl,
  googlePhoto,
  onChange,
}: {
  userId: string
  displayName: string
  avatarUrl: string | null
  googlePhoto?: string | null
  onChange: (url: string | null) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleFile(file: File) {
    setBusy(true)
    setError(null)
    try {
      const blob = await toSquareJpeg(file)
      const path = `${userId}.jpg`
      const { error: upErr } = await supabase.storage
        .from('avatars')
        // A year-long cache is safe because the URL we store carries a ?v=
        // stamp, so replacing your photo produces a different URL. Without this
        // the default is one hour, and avatars become the single biggest
        // consumer of the Supabase free egress allowance.
        .upload(path, blob, {
          upsert: true,
          contentType: 'image/jpeg',
          cacheControl: '31536000',
        })
      if (upErr) throw upErr
      const { data } = supabase.storage.from('avatars').getPublicUrl(path)
      // Cache-bust so a replaced picture shows up immediately.
      onChange(`${data.publicUrl}?v=${Date.now()}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex items-center gap-4">
      <Avatar profile={{ display_name: displayName, avatar_url: avatarUrl }} size={72} />
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={busy}
            className="rounded-full border border-line px-3 py-1.5 text-sm hover:bg-paper disabled:opacity-50"
          >
            {busy ? 'Uploading…' : avatarUrl ? 'Replace photo' : 'Upload photo'}
          </button>
          {googlePhoto && googlePhoto !== avatarUrl ? (
            <button
              type="button"
              onClick={() => onChange(googlePhoto)}
              className="rounded-full border border-line px-3 py-1.5 text-sm hover:bg-paper"
            >
              Use Google photo
            </button>
          ) : null}
          {avatarUrl ? (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="rounded-full px-3 py-1.5 text-sm text-muted hover:text-ink"
            >
              Remove
            </button>
          ) : null}
        </div>
        <p className="text-xs text-muted">Squared and shrunk to 256px in your browser.</p>
        {error ? <p className="text-xs text-down">{error}</p> : null}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void handleFile(file)
          e.target.value = ''
        }}
      />
    </div>
  )
}
