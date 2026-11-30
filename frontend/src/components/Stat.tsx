import type { ReactNode } from 'react'

// One number with its label (DESIGN.md §6.23).
export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-md border border-line bg-card p-4">
      <div className="text-caption text-ink-3">{label}</div>
      <div className="font-mono text-stat font-medium tabular-nums">{value}</div>
      {hint != null && <div className="mt-1 text-small text-ink-3">{hint}</div>}
    </div>
  )
}
