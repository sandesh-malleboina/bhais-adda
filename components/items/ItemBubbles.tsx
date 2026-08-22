'use client'
import { ItemIcon } from './ItemIcon'
import { itemMeta, type PlanItem } from '@/lib/items'

/**
 * The attached items as one tight row of circles — the same shape as the faces
 * on a plan, which is where the idea comes from.
 *
 * 32px with a −8px overlap on every screen size. Ten of them is 224px, so the
 * row still fits the narrowest phone on one line, and the board column is only
 * 672px on a desktop anyway — growing them there would gain nothing and cost the
 * run of ten.
 */
export default function ItemBubbles({
  items,
  onOpen,
  showCount = true,
}: {
  items: PlanItem[]
  onOpen?: (item: PlanItem) => void
  showCount?: boolean
}) {
  if (items.length === 0) return null

  return (
    <div className="flex flex-wrap items-center gap-y-1.5">
      <div className="flex items-center">
        {items.map((item, i) => {
          const meta = itemMeta(item.kind)
          const label = item.kind === 'place' ? item.label || meta.label : meta.label
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpen?.(item)}
              title={label}
              aria-label={`Open ${label}`}
              style={{
                background: `var(--k-${item.kind}-bg)`,
                marginLeft: i === 0 ? 0 : -8,
                zIndex: items.length - i,
              }}
              className="grid size-8 shrink-0 place-items-center rounded-full border-2 border-surface transition-transform hover:z-20! hover:scale-110 focus-visible:z-20! focus-visible:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ItemIcon kind={item.kind} size={16} />
            </button>
          )
        })}
      </div>
      {showCount ? (
        <span className="ml-2.5 text-xs text-muted">
          {items.length} {items.length === 1 ? 'thing' : 'things'} attached
        </span>
      ) : null}
    </div>
  )
}
