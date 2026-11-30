import { Check } from 'lucide-react'
import type { Language } from '../api'
import { neNum } from './LevelStars'

// DESIGN.md §6.15: the days a child read this week (UX_AUDIT §5: reward coming daily without a
// streak). It counts up and starts fresh each week; nothing is ever "lost" or "broken". Shape, not
// colour alone: a read day is filled with a tick, today has a ring, other days are an outline.
// From the server's reading times (learner.read_at), so it is the same on every device.

export const NE_DAYS = ['आ', 'सो', 'मं', 'बु', 'बि', 'शु', 'श'] // a Nepali week starts on Sunday
export const EN_DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`

export function weekDays(readAt: number[], now = new Date()): { date: Date; read: boolean; today: boolean }[] {
  const read = new Set(readAt.map((s) => key(new Date(s * 1000))))
  const sunday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay())
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + i)
    return { date, read: read.has(key(date)), today: key(date) === key(now) }
  })
}

export function WeekDays({ readAt, lang, size = 'lg' }: { readAt: number[]; lang: Language; size?: 'lg' | 'sm' }) {
  const days = weekDays(readAt)
  const n = days.filter((d) => d.read).length
  const isNe = lang === 'ne'
  const dot = size === 'lg' ? 'size-10' : 'size-7'
  return (
    <div className="flex flex-col items-center gap-2">
      <ol className="m-0 flex list-none gap-1.5 p-0" aria-label={isNe ? `यो हप्ता ${neNum(n)} दिन` : `${n} days this week`}>
        {days.map((d, i) => (
          <li key={i} className="flex flex-col items-center gap-0.5">
            <span className={`flex ${dot} items-center justify-center rounded-full ${
              d.read ? 'bg-leaf text-on-primary' : 'border-2 border-line-strong'} ${d.today ? 'ring-4 ring-sun' : ''}`}>
              {d.read && <Check size={size === 'lg' ? 20 : 14} strokeWidth={3} />}
            </span>
            <span className={`${isNe ? 'font-story-ne' : 'font-story-en'} text-caption text-ink-3`}>{(isNe ? NE_DAYS : EN_DAYS)[i]}</span>
          </li>
        ))}
      </ol>
      {size === 'lg' && n > 0 && (
        <p className={`m-0 ${isNe ? 'font-story-ne' : 'font-story-en'} text-child-label font-semibold`}>
          {isNe ? `यो हप्ता ${neNum(n)} दिन पढ्यौ!` : `You read on ${n} ${n === 1 ? 'day' : 'days'} this week!`}
        </p>
      )}
    </div>
  )
}
