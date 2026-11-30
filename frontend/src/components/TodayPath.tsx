import type { ComponentType } from 'react'
import { ArrowRight, BookOpen, Calculator, Check, GraduationCap, Sparkles } from 'lucide-react'
import { ClapIcon } from './ClapIcon'
import { go } from '../nav'
import { STEPS, nextStep, read, routeOf, type Step, type Today } from '../today'

// DESIGN.md §6.12: the child's one big button on their home: today's reading as a 3-stop path
// (warm-up, story, game). Each stop by shape, not colour alone: done = filled with a tick,
// now = ringed and bigger, ahead = dashed outline. Goal-gradient: the next stop is always one tap.

type Icon = ComponentType<{ size?: number; strokeWidth?: number; className?: string }>
const GAME_ICON: Record<Today['game'], Icon> = { clap: ClapIcon, teach: GraduationCap, maths: Calculator }
const icon = (s: Step, t: Today): Icon => (s === 'warmup' ? Sparkles : s === 'story' ? BookOpen : GAME_ICON[t.game])

export function StepDots({ today, size = 'lg' }: { today: Today; size?: 'lg' | 'sm' }) {
  const now = nextStep(today)
  const dot = size === 'lg' ? 'size-12' : 'size-8'
  const iconSize = size === 'lg' ? 24 : 16
  return (
    <ol className="m-0 flex list-none items-center gap-2 p-0" aria-label={`${today.done.length} of ${STEPS.length}`}>
      {STEPS.map((s, i) => {
        const Icon = icon(s, today)
        const done = today.done.includes(s)
        const current = s === now
        return (
          <li key={s} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden className={`h-1 w-4 rounded-full ${done || current ? 'bg-current' : 'bg-current opacity-30'}`} />}
            <span
              className={`relative flex ${dot} items-center justify-center rounded-full ${
                done ? 'bg-leaf text-on-primary' : current ? 'bg-card text-primary ring-4 ring-sun' : 'border-2 border-dashed border-current opacity-70'
              }`}
            >
              {done ? <Check size={iconSize} strokeWidth={3} /> : <Icon size={iconSize} strokeWidth={2} />}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export function TodayPath({ learnerId, today }: { learnerId: string; today: Today }) {
  const isNe = today.lang === 'ne'
  const font = isNe ? 'font-story-ne' : 'font-story-en'
  const finished = nextStep(today) === 'done'
  return (
    <a
      href={routeOf(learnerId, today)}
      data-tap="choose"
      className={`flex min-h-tap-core w-full flex-col items-center gap-3 rounded-2xl border-2 border-b-4 px-4 py-5 text-center transition-transform duration-150 active:translate-y-1 ${
        finished ? 'border-leaf-edge bg-leaf-soft text-ink' : 'border-primary-hover bg-primary text-on-primary'
      }`}
    >
      <span className={`${font} text-child-title font-bold`}>
        {finished ? (isNe ? 'आज राम्रो पढ्यौ!' : 'Great reading today!') : isNe ? 'आजको पढाइ!' : "Today's reading!"}
      </span>
      <StepDots today={today} />
    </a>
  )
}

/** At the end of a step opened from the Today path: on to the next stop. */
export function TodayNext({ learnerId, lang }: { learnerId: string; lang: Today['lang'] }) {
  const t = read(learnerId)
  if (!t) return null
  return (
    <button
      type="button"
      onClick={() => go(routeOf(learnerId, read(learnerId) ?? t))} // fresh: the step was just marked done
      className="flex min-h-tap-core w-full items-center justify-center gap-3 rounded-2xl border-2 border-b-4 border-primary-hover bg-primary px-6 text-child-label font-bold text-on-primary active:translate-y-1"
    >
      <StepDots today={t} size="sm" />
      <span className={lang === 'ne' ? 'font-story-ne' : 'font-story-en'}>{lang === 'ne' ? 'अगाडि' : 'Next'}</span>
      <ArrowRight size={28} />
    </button>
  )
}
