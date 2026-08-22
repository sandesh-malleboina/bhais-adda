'use client'
import { useState } from 'react'
import Overlay from '../Overlay'
import { ItemBadge } from './ItemIcon'
import { detectKind, isUsableUrl, itemMeta, type ItemKind } from '@/lib/items'

/**
 * One shape for all six link kinds — only the icon, the title and the hint
 * change, so there is a single place to fix anything about pasting a link.
 *
 * The check under the field is the point: it says whether the paste was
 * understood, and if it plainly belongs to a different kind it offers to move it
 * rather than refusing. A wrong paste is a wrong sheet, not a mistake.
 */
export default function LinkEntry({
  kind,
  onAdd,
  onSwitchKind,
  onClose,
}: {
  kind: ItemKind
  onAdd: (url: string) => void
  onSwitchKind: (kind: ItemKind, url: string) => void
  onClose: () => void
}) {
  const meta = itemMeta(kind)
  const [url, setUrl] = useState('')
  const trimmed = url.trim()
  const guessed = detectKind(trimmed)
  const usable = isUsableUrl(trimmed, kind)
  const mismatch = guessed && guessed !== kind ? guessed : null

  return (
    <Overlay onClose={onClose} width="sm:max-w-md">
      <div className="flex items-center gap-2.5 px-4 pb-2 pt-3">
        <ItemBadge kind={kind} />
        <h2 className="flex-1 font-semibold">{meta.label}</h2>
        <button onClick={onClose} aria-label="Close" className="rounded-full px-2 py-1 text-muted hover:bg-paper">
          ✕
        </button>
      </div>

      <div className="px-4">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder={meta.placeholder}
          aria-label={meta.label}
          inputMode="url"
          autoFocus
          className="w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-sm outline-none focus:border-accent"
        />
        <p className="mt-2 text-xs leading-relaxed text-muted">{meta.hint}</p>

        {trimmed && mismatch ? (
          <button
            type="button"
            onClick={() => onSwitchKind(mismatch, trimmed)}
            className="mt-2.5 block w-full rounded-lg bg-accent-soft px-3 py-2 text-left text-xs text-accent"
          >
            that looks like {itemMeta(mismatch).label} — add it as that instead?
          </button>
        ) : null}

        {trimmed && !mismatch && usable ? (
          <p className="mt-2.5 rounded-lg px-3 py-2 text-xs" style={{ background: `var(--k-${kind}-bg)`, color: `var(--k-${kind})` }}>
            ✓ looks right
          </p>
        ) : null}

        {trimmed && !usable ? (
          <p className="mt-2.5 rounded-lg bg-paper px-3 py-2 text-xs text-down">
            that needs to start with {kind === 'pay' ? 'https:// or upi://' : 'https://'}
          </p>
        ) : null}
      </div>

      <div className="flex items-center gap-3 p-4">
        <span className="flex-1" />
        <button onClick={onClose} className="text-sm text-muted hover:text-ink">nvm</button>
        <button
          onClick={() => onAdd(trimmed)}
          disabled={!usable}
          className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-45"
        >
          add
        </button>
      </div>
    </Overlay>
  )
}
