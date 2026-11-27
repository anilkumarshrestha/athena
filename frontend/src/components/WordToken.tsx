import type { Language } from '../api'

export type Outcome = 'pending' | 'correct' | 'substituted' | 'omitted' | 'self_corrected'

// DESIGN.md §2 outcome table: colour AND shape for every state.
// Pending keeps a transparent underline so the outcome colour fades in (§4).
const OUTCOME: Record<Outcome, string> = {
  pending: 'text-ink decoration-transparent decoration-3',
  correct: 'text-ink decoration-correct decoration-solid decoration-3',
  substituted: 'text-ink decoration-substituted decoration-wavy decoration-2',
  omitted: 'text-ink-3 outline-2 outline-dashed outline-omitted rounded-sm',
  self_corrected: 'text-ink decoration-selfcorrected decoration-solid decoration-3 relative',
}

export function WordToken({
  text,
  lang,
  outcome = 'pending',
  active = false,
  selected = false,
  dataWord,
  look = 'text',
  onTap,
}: {
  text: string
  lang: Language
  outcome?: Outcome
  active?: boolean
  selected?: boolean // tapped for help: filled + ringed (shape, not colour alone)
  dataWord?: number
  look?: 'text' | 'tile' // tile: a chunky word button, for games where tapping a word is the task
  onTap?: () => void
}) {
  const tile = look === 'tile'
  return (
    <span
      data-word={dataWord}
      aria-pressed={onTap ? selected : undefined}
      onClick={onTap}
      role={onTap ? 'button' : undefined}
      tabIndex={onTap ? 0 : undefined}
      onKeyDown={onTap ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onTap()) : undefined}
      className={[
        tile ? '' : 'inline-block px-0.5',
        'underline-offset-6 transition-colors duration-200',
        outcome === 'omitted' ? '' : 'underline',
        lang === 'ne' ? 'font-story-ne font-medium' : 'font-story-en',
        OUTCOME[outcome],
        // tile (DESIGN.md §6.1): a 3D word button; flat once it can't be tapped
        tile ? 'relative flex min-h-tap min-w-tap items-center justify-center rounded-lg border-2 px-3' : '', // "a" is a 64px target too
        tile && active ? 'border-primary bg-primary-soft' : tile ? 'bg-card' : '',
        tile && !active ? (onTap ? 'border-line-strong' : 'border-line') : '',
        tile && onTap ? 'cursor-pointer border-b-4 active:translate-y-1 active:border-b-2' : '',
        !tile && active ? 'bg-primary-soft rounded-sm' : '',
        selected ? 'rounded-sm bg-primary-soft ring-2 ring-primary' : '',
        // tap target ≥ 64px tall (DESIGN.md §4) without moving the lines: an invisible hit area
        !tile && onTap ? 'relative cursor-pointer before:absolute before:inset-x-0 before:-inset-y-3' : '',
      ].join(' ')}
    >
      {text}
      {outcome === 'self_corrected' && (
        <span aria-hidden className="absolute -top-1 right-0 size-2 rounded-full bg-selfcorrected" />
      )}
    </span>
  )
}
