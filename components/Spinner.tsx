export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-muted">
      <span className="size-4 animate-spin rounded-full border-2 border-line border-t-accent" />
      {label ? <span className="text-sm">{label}</span> : null}
    </div>
  )
}

export function FullPage({ label }: { label?: string }) {
  return (
    <div className="grid min-h-dvh place-items-center">
      <Spinner label={label} />
    </div>
  )
}
