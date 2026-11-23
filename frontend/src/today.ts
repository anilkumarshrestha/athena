import type { Language, Learner } from './api'
import { learns } from './learner'

// Today's reading (UX_AUDIT §8.2, DESIGN.md §6.12): one short path a child can follow alone,
// warm-up -> story -> one game -> a calm "great reading" (peak-end). Not one per day: a child who
// wants more taps "Read more" for another round (their choice, never autoplay); the only daily
// limit is the parent's time limit. Kept per child per day on this device.
// (The questions step joins after the story with UX-G.)

export type Step = 'warmup' | 'story' | 'game'
export type Game = 'clap' | 'teach' | 'maths'
export const STEPS: Step[] = ['warmup', 'story', 'game']

export type Today = {
  date: string // local day, YYYY-MM-DD
  lang: Language
  game: Game
  done: Step[]
  learned: string[] // letters mastered in today's story
  words: number // words read right in today's story
  round?: number // 1, 2, ...: rounds of the path done today
  langs?: Language[] // the languages and games to rotate through on another round
  games?: Game[]
}

const key = (id: string) => `athena.today.${id}`
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const dayNumber = () => Math.floor(Date.now() / 86_400_000)

/** Today's plan for this child: a new one each day. A child learning both languages alternates
 * them by day; the game rotates through the ones the parent has left on. */
export function todayOf(l: Learner): Today {
  const saved = read(l.id)
  if (saved && saved.date === day()) return saved
  const langs = (['ne', 'en'] as const).filter((x) => learns(l, x))
  const games: Game[] = ['clap', ...(l.controls.teach !== false ? ['teach' as const] : []), ...(l.controls.maths !== false ? ['maths' as const] : [])]
  const n = dayNumber()
  const t: Today = { date: day(), lang: langs[n % langs.length] ?? 'ne', game: games[n % games.length], done: [], learned: [], words: 0,
    round: 1, langs, games }
  write(l.id, t)
  return t
}

export function nextStep(t: Today): Step | 'done' {
  return STEPS.find((s) => !t.done.includes(s)) ?? 'done'
}

/** Where the Today button (or "Next" at the end of a step) goes. */
export function routeOf(id: string, t: Today): string {
  const s = nextStep(t)
  if (s === 'warmup') return `/warmup/${id}/${t.lang}`
  if (s === 'story') return `/read/${id}/${t.lang}?today`
  if (s === 'game') return `/${t.game}/${id}/${t.lang}?today`
  return `/done/${id}`
}

/** Mark a step finished (once). Extra facts from the story go to the done-for-today card. */
export function markDone(id: string, step: Step, extra: Partial<Pick<Today, 'learned' | 'words'>> = {}): void {
  const t = read(id)
  if (!t || t.date !== day() || t.done.includes(step)) return
  // words and letters add up over the day's rounds
  const learned = [...new Set([...t.learned, ...(extra.learned ?? [])])]
  write(id, { ...t, words: t.words + (extra.words ?? 0), learned, done: [...t.done, step] })
}

/** Another round of the path, when the child chooses "Read more": the next game in the rotation,
 * and the other language for a child learning both. Words and letters of the day add up. */
export function nextRound(id: string): Today | null {
  const t = read(id)
  if (!t || t.date !== day()) return null
  const round = (t.round ?? 1) + 1
  const langs = t.langs?.length ? t.langs : [t.lang]
  const games = t.games?.length ? t.games : [t.game]
  const next: Today = { ...t, round, done: [], lang: langs[(dayNumber() + round - 1) % langs.length],
    game: games[(dayNumber() + round - 1) % games.length] }
  write(id, next)
  return next
}

/** This screen was opened from the Today path (…?today), not from free play. */
export const inToday = (): boolean => new URLSearchParams(location.search).has('today')

export function read(id: string): Today | null {
  try {
    return JSON.parse(localStorage.getItem(key(id)) ?? 'null') as Today | null
  } catch {
    return null
  }
}
function write(id: string, t: Today): void {
  try {
    localStorage.setItem(key(id), JSON.stringify(t))
  } catch {
    /* storage blocked: the path still works, it just forgets on reload */
  }
}
