import { useRef, type KeyboardEvent } from 'react'

// Adult tabs (DESIGN.md §6.22). `md` splits a page into sections; `sm` is the language switch
// inside a tab. Selected = bar + weight (md) or fill + border (sm), never colour alone.

export type Tab<T extends string> = { id: T; label: string; count?: number }

export function Tabs<T extends string>({
  tabs, value, onChange, size = 'md', label, className = '',
}: {
  tabs: Tab<T>[]
  value: T
  onChange: (id: T) => void
  size?: 'md' | 'sm'
  label: string
  className?: string
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  if (size === 'sm' && tabs.length < 2) return null // one language: no switch

  const move = (e: KeyboardEvent, i: number) => {
    const n = tabs.length
    const to = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n
      : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (to < 0) return
    e.preventDefault()
    onChange(tabs[to].id)
    refs.current[to]?.focus()
  }

  const wrap = size === 'md'
    ? 'flex overflow-x-auto border-b border-line'
    : 'inline-flex gap-1 rounded-md bg-paper-sunken p-1'
  const item = (on: boolean) => size === 'md'
    ? `-mb-px flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-4 text-body transition-colors duration-150 ${
        on ? 'border-primary font-semibold text-ink' : 'border-transparent text-ink-2 hover:text-ink'}`
    : `flex min-h-10 items-center whitespace-nowrap rounded-md border px-4 text-body transition-colors duration-150 ${
        on ? 'border-line-strong bg-card font-semibold text-ink' : 'border-transparent text-ink-2 hover:text-ink'}`

  return (
    <div role="tablist" aria-label={label} className={`${wrap} ${className}`}>
      {tabs.map((t, i) => {
        const on = t.id === value
        return (
          <button key={t.id} ref={(el) => { refs.current[i] = el }} type="button" role="tab" aria-selected={on}
            tabIndex={on ? 0 : -1} onClick={() => onChange(t.id)} onKeyDown={(e) => move(e, i)} className={item(on)}>
            {t.label}
            {t.count != null && <span className="font-mono text-small font-normal text-ink-3 tabular-nums">{t.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
