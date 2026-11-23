import { Star } from 'lucide-react'
import type { Learner } from '../api'

// Level as stars: growth, not a grade. Filled vs outlined stars (shape, not colour alone,
// DESIGN.md §2); the number is in the label for screen readers and grown-ups. Maths has 5 levels.
export const MATHS_LEVELS = 5
export function LevelStars({ level, size = 16, className = '', of = MATHS_LEVELS }: { level: number; size?: number; className?: string; of?: number }) {
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`} role="img" aria-label={`level ${level} of ${of}`}>
      {Array.from({ length: of }, (_, k) => k + 1).map((i) => (
        <Star key={i} size={size} strokeWidth={2} className={i <= level ? 'fill-sun text-sun-edge' : 'text-ink-4'} />
      ))}
    </span>
  )
}

const NE = '०१२३४५६७८९'
export const neNum = (n: number) => String(n).replace(/\d/g, (d) => NE[+d])

/** Letters (Nepali) or sounds (English) the child reads confidently: mastered units. */
export function knownCount(l: Learner, lang: 'ne' | 'en'): number {
  return (l.units[lang] ?? []).filter((u) => u.state === 'mastered').length
}
