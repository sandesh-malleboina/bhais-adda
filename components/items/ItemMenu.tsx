'use client'
import Overlay from '../Overlay'
import { ItemBadge } from './ItemIcon'
import { ITEM_KINDS, MAX_ITEMS, type ItemKind } from '@/lib/items'

/**
 * "add to this plan" — the seven things, each with the one line that says what
 * belongs in it. Uses the shared Overlay, so it is a sheet on a phone and a
 * centred dialog on a desktop.
 *
 * Every row is listed even at the limit; the count in the header and the notice
 * at the bottom explain why nothing happens, which beats a menu that silently
 * loses its options.
 */
export default function ItemMenu({
  used,
  onPick,
  onClose,
}: {
  used: number
  onPick: (kind: ItemKind) => void
  onClose: () => void
}) {
  const full = used >= MAX_ITEMS

  return (
    <Overlay onClose={onClose} width="sm:max-w-sm">
      <div className="flex items-baseline justify-between gap-3 px-4 pb-2 pt-3">
        <h2 className="font-semibold">add to this plan</h2>
        <span className="text-xs text-muted">
          {used} of {MAX_ITEMS} used
        </span>
      </div>

      <div className="px-2 pb-2">
        {ITEM_KINDS.map((meta) => (
          <button
            key={meta.kind}
            type="button"
            disabled={full}
            onClick={() => onPick(meta.kind)}
            className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors hover:bg-paper disabled:opacity-45 disabled:hover:bg-transparent"
          >
            <ItemBadge kind={meta.kind} size={34} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{meta.label}</span>
              <span className="block text-xs text-muted">{meta.blurb}</span>
            </span>
            <span aria-hidden className="text-sm text-muted">›</span>
          </button>
        ))}
      </div>

      {full ? (
        <p className="mx-4 mb-4 rounded-lg bg-accent-soft px-3 py-2 text-xs text-accent">
          {MAX_ITEMS} is the limit. Remove one to add another.
        </p>
      ) : null}
    </Overlay>
  )
}
