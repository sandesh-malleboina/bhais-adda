/** Shimmering ghost-shapes of the content that's coming — reads faster than a spinner. */
export function CardSkeletons({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="rounded-card border border-line bg-surface p-4">
          <div className="flex gap-3">
            <div className="skeleton h-16 w-8 rounded-md" />
            <div className="flex-1 space-y-2.5">
              <div className="skeleton h-4 w-3/5 rounded-md" />
              <div className="skeleton h-3 w-4/5 rounded-md" />
              <div className="skeleton h-3 w-2/5 rounded-md" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export function RowSkeletons({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-1 p-3" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3 py-2">
          <div className="skeleton size-9 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <div className="skeleton h-3 w-2/5 rounded-md" />
            <div className="skeleton h-2.5 w-3/5 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  )
}
