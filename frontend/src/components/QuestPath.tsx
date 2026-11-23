import { BookOpen, Check, Flag, Gauge, Lock, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { api, type Language, type Quest, type QuestStop } from '../api'
import { unitGlyph } from '../units'
import { neNum } from './LevelStars'
import { StepDots } from './TodayPath'
import { UnitChip } from './UnitChip'
import { phraseUrl, say } from '../speech'
import { go } from '../nav'
import { nextRound, nextStep, routeOf, type Today } from '../today'

// DESIGN.md §6.14: the quest path on the child's home (UX_AUDIT §8). It climbs from where the
// letter game placed the child, through the letter levels, bigger stories and faster reading.
// Stops by shape and icon, never colour alone: done = leaf fill + tick; current = bigger, sun ring,
// gentle pulse, the child's picture and "Today's reading!" under it; locked = sunken + lock
// ("Finish this one first!" when tapped). A done stop opens what was learned there.

const say_ = (lang: Language, ne: string, en: string) => (lang === 'ne' ? ne : en)
const num = (lang: Language, n: number) => (lang === 'ne' ? neNum(n) : String(n))

/** What a stop is called (shown under it; numbers only for ages 9+). */
function label(s: QuestStop, lang: Language, numbers: boolean): string {
  if (s.kind === 'start') return say_(lang, 'यहाँबाट सुरु', 'You started here')
  if (s.kind === 'stories') return say_(lang, 'ठूला कथा', 'Bigger stories')
  if (s.kind === 'speed') return numbers ? say_(lang, `मिनेटमा ${num(lang, s.n)} शब्द`, `${s.n} words a minute`) : say_(lang, 'छिटो पढ', 'Faster reading')
  return numbers ? say_(lang, `तह ${num(lang, s.n)}`, `Level ${s.n}`) : ''
}

function StopIcon({ s, lang }: { s: QuestStop; lang: Language }) {
  if (s.done) return <Check size={36} strokeWidth={3} />
  if (s.locked) return <Lock size={30} strokeWidth={2} />
  if (s.kind === 'start') return <Flag size={32} />
  if (s.kind === 'stories') return <BookOpen size={32} />
  if (s.kind === 'speed') return <Gauge size={32} />
  // a letter level: its first letter still to learn
  const first = s.units.find((u) => u.state !== 'mastered') ?? s.units[0]
  return <span className={`${lang === 'ne' ? 'font-story-ne' : 'font-story-en'} text-child-title font-bold leading-none`}>{first ? unitGlyph(first.unit) : '?'}</span>
}

// The trail winds: each stop sits a little left or right of centre (percent of the width).
const TRAIL = [50, 68, 76, 68, 50, 32, 24, 32]
const xOf = (i: number) => TRAIL[i % TRAIL.length]

export function QuestPath({ quest, lang, avatarUrl, numbers, today, learnerId }: {
  quest: Quest; lang: Language; avatarUrl: string; numbers: boolean; today: Today | null; learnerId: string
}) {
  const [open, setOpen] = useState<QuestStop | null>(null)
  const [shake, setShake] = useState<number | null>(null)
  const here = useRef<HTMLDivElement | null>(null)
  const current = quest.current
  useEffect(() => {
    here.current?.scrollIntoView({ block: 'center' }) // a block body: an effect must not return a value
  }, [current])

  const font = lang === 'ne' ? 'font-story-ne' : 'font-story-en'
  const tap = (s: QuestStop, i: number) => {
    if (s.locked) {
      say(phraseUrl(lang, 'quest_locked'))
      setShake(i)
      setTimeout(() => setShake(null), 400)
    } else if (i !== current) setOpen(s)
  }

  // drawn top-down from the far end, so the path climbs from the start at the bottom
  const order = quest.stops.map((s, i) => ({ s, i })).reverse()
  const rows: ReactNode[] = []
  order.forEach(({ s, i }, k) => {
    if (k > 0) {
      rows.push(
        <div key={`trail-${i}`} aria-hidden className="relative h-10">
          {[0.25, 0.5, 0.75].map((t) => (
            <span key={t} className={`absolute size-2 -translate-x-1/2 rounded-full ${i < current ? 'bg-leaf' : 'bg-line-strong'}`}
              style={{ left: `${xOf(i + 1) + (xOf(i) - xOf(i + 1)) * t}%`, top: `${t * 100}%` }} />
          ))}
        </div>,
      )
    }
    const isCurrent = i === current && !s.done
    rows.push(
      <div key={`stop-${i}`} ref={isCurrent ? here : undefined} className="relative flex flex-col" style={{ paddingLeft: `${xOf(i)}%` }}>
        <div className="flex -translate-x-1/2 flex-col items-center gap-1">
          <div className="relative">
            {isCurrent && (
              // the child's picture on the side facing the middle, so it never touches the screen edge
              <img src={avatarUrl} alt="" className={`absolute top-2 size-12 rounded-full border-4 border-sun bg-card object-cover ${xOf(i) < 50 ? '-right-12' : '-left-12'}`} />
            )}
            <button
              type="button"
              onClick={() => tap(s, i)}
              aria-label={`${label(s, lang, true) || (lang === 'ne' ? 'अक्षर' : 'Letters')}${s.done ? (lang === 'ne' ? ', सकियो' : ', done') : s.locked ? (lang === 'ne' ? ', बन्द' : ', locked') : ''}`}
              data-tap={s.locked ? 'none' : undefined}
              className={`flex items-center justify-center rounded-full border-b-4 transition-transform duration-150 active:translate-y-1 ${
                isCurrent ? 'size-24 animate-quest-pulse border-primary-hover bg-primary text-on-primary ring-4 ring-sun'
                : s.done ? 'size-tap-core border-leaf-edge bg-leaf text-on-primary'
                : s.locked ? 'size-tap-core border-line-strong bg-paper-sunken text-ink-3'
                : 'size-tap-core border-2 border-primary-hover bg-card text-primary' // open: bigger stories still to reach
              } ${shake === i ? 'animate-quest-shake' : ''}`}
            >
              <StopIcon s={s} lang={lang} />
            </button>
          </div>
          {label(s, lang, numbers) && <span className={`${font} text-small font-semibold text-ink-2`}>{label(s, lang, numbers)}</span>}
        </div>
      </div>,
    )
    if (isCurrent) rows.push(<TodayBubble key="today" learnerId={learnerId} today={today} lang={lang} />)
  })

  return (
    <div className="relative pb-4">
      {rows}
      {open && <StopSheet stop={open} lang={lang} onClose={() => setOpen(null)} numbers={numbers} />}
    </div>
  )
}

/** Under the current stop: today's reading (or, once done, the calm goodbye). */
function TodayBubble({ learnerId, today, lang }: { learnerId: string; today: Today | null; lang: Language }) {
  const font = lang === 'ne' ? 'font-story-ne' : 'font-story-en'
  // the path of the other language: a story in this language, outside today's plan
  if (!today || today.lang !== lang) {
    return (
      <a href={`/read/${learnerId}/${lang}`} className="mx-auto mt-3 flex min-h-tap-core w-full max-w-80 items-center justify-center gap-2 rounded-2xl border-2 border-b-4 border-primary-hover bg-primary px-5 text-on-primary active:translate-y-1">
        <BookOpen size={28} /> <span className={`${font} text-child-label font-bold`}>{lang === 'ne' ? 'नेपाली पढ' : 'Read in English'}</span>
      </a>
    )
  }
  const finished = nextStep(today) === 'done'
  if (finished) {
    // a round is done: praise, and more only if the child wants it (never one-per-day; the parent's
    // time limit is the only limit)
    return (
      <div className="mx-auto mt-3 flex w-full max-w-80 flex-col items-center gap-2 rounded-2xl border-2 border-b-4 border-leaf-edge bg-leaf-soft px-4 py-3 text-center text-ink">
        <span className={`${font} text-child-label font-bold`}>{lang === 'ne' ? 'आज राम्रो पढ्यौ!' : 'Great reading today!'}</span>
        <button type="button" onClick={() => { const t = nextRound(learnerId); if (t) go(routeOf(learnerId, t)) }}
          className="flex min-h-tap-core items-center gap-2 rounded-2xl border-2 border-b-4 border-primary-hover bg-primary px-6 text-child-label font-bold text-on-primary active:translate-y-1">
          <BookOpen size={26} /> <span className={font}>{lang === 'ne' ? 'अझै पढौँ' : 'Read more'}</span>
        </button>
      </div>
    )
  }
  return (
    <a href={routeOf(learnerId, today)} data-tap="choose"
      className="mx-auto mt-3 flex min-h-tap-core w-full max-w-80 flex-col items-center gap-2 rounded-2xl border-2 border-b-4 border-primary-hover bg-primary px-4 py-3 text-center text-on-primary active:translate-y-1">
      <span className={`${font} text-child-label font-bold`}>{lang === 'ne' ? 'आजको पढाइ!' : "Today's reading!"}</span>
      <StepDots today={today} size="sm" />
    </a>
  )
}

/** A stop without letters: what it took, or what it takes. */
function explain(s: QuestStop, lang: Language): string {
  if (s.kind === 'stories')
    return s.done
      ? say_(lang, 'अब तिमी ठूला कथा पढ्छौ!', 'You read bigger stories now!')
      : say_(lang, 'कथा राम्ररी पढ्दै जानुस्, कथा ठूला हुँदै जान्छन्।', 'Keep reading stories well, and they will grow bigger.')
  return s.done
    ? say_(lang, `तिमी मिनेटमा ${num(lang, s.n)} शब्द पढ्छौ!`, `You read ${s.n} words a minute!`)
    : say_(lang, 'कथा फेरि फेरि पढ्दा छिटो हुन्छौ।', 'Read your stories again and again to get faster.')
}

/** What was learned at a stop: its letters, tap to hear. */
function StopSheet({ stop, lang, onClose, numbers }: { stop: QuestStop; lang: Language; onClose: () => void; numbers: boolean }) {
  const playing = useRef<HTMLAudioElement | null>(null)
  useEffect(() => () => playing.current?.pause(), [])
  const play = (unit: string) => {
    playing.current?.pause()
    playing.current = new Audio(api.letterAudioUrl(lang, unit))
    playing.current.play().catch(() => {})
  }
  return (
    <div role="dialog" aria-modal className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-story rounded-t-2xl border-2 border-b-0 border-line-strong bg-card p-5 shadow-float">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className={`${lang === 'ne' ? 'font-story-ne' : 'font-story-en'} text-child-label font-bold`}>
          {label(stop, lang, numbers) || (lang === 'ne' ? 'सिकेका अक्षर' : 'Letters you learned')}
        </span>
        <button type="button" onClick={onClose} aria-label={lang === 'ne' ? 'बन्द' : 'Close'} data-tap="nav"
          className="flex size-tap items-center justify-center rounded-full text-ink-2 hover:bg-paper-sunken">
          <X size={28} />
        </button>
      </div>
      {stop.units.length === 0 && (
        <p className={`m-0 ${lang === 'ne' ? 'font-story-ne' : 'font-story-en'} text-child-label text-ink-2`}>{explain(stop, lang)}</p>
      )}
      <div className="flex max-h-72 flex-wrap gap-2 overflow-y-auto">
        {stop.units.map((u) => (
          <button key={u.unit} type="button" onClick={() => play(u.unit)} aria-label={lang === 'ne' ? 'सुन्नुस्' : 'Hear it'} className="rounded-lg">
            <UnitChip unit={u.unit} state={u.state === 'excluded' ? 'practicing' : u.state} size="lg" lang={lang} />
          </button>
        ))}
      </div>
    </div>
  )
}
