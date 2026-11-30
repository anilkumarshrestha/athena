import { BookOpen, Check, Flag, Gauge, Lock, Play, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { api, type Language, type Quest, type QuestStop } from '../api'
import { neNum } from './LevelStars'
import { HIMALAYA_FOOT, QuestScenery, Summit } from './QuestScenery'
import { UnitChip } from './UnitChip'
import { phraseUrl, say } from '../speech'
import { go } from '../nav'
import { nextRound, nextStep, routeOf, STEPS, type Today } from '../today'

// DESIGN.md §6.14: the quest path on the child's home (UX_AUDIT §8). It climbs from where the
// letter game placed the child, through the letter levels, bigger stories and faster reading, over
// a cartoon meadow seen from above (QuestScenery).
// The path scrolls on its own (the home around it never does) and opens centred on the child.
// Stops by shape and icon, never colour alone: done = gold medal + tick; current = the child's
// own picture, big, sun ring, gentle pulse, a play badge (tap = today's reading); locked = sunken
// + lock ("Finish this one first!" when tapped). A done stop opens what was learned there.

const say_ = (lang: Language, ne: string, en: string) => (lang === 'ne' ? ne : en)
const num = (lang: Language, n: number) => (lang === 'ne' ? neNum(n) : String(n))

/** What a stop is called under it. The first stop of every path is Basecamp, where the climb to the
 * Himalaya starts. Letter levels show no "Level N" (the medal says enough). */
function label(s: QuestStop, lang: Language, numbers: boolean, first = false): string {
  if (first || s.kind === 'start') return say_(lang, 'बेस क्याम्प', 'Basecamp')
  if (s.kind === 'stories') return say_(lang, 'ठूला कथा', 'Bigger stories')
  if (s.kind === 'speed') return numbers ? say_(lang, `मिनेटमा ${num(lang, s.n)} शब्द`, `${s.n} words a minute`) : say_(lang, 'छिटो पढ', 'Faster reading')
  return ''
}
/** The full name, for screen readers and the letters sheet. */
const fullName = (s: QuestStop, lang: Language, first = false) => label(s, lang, true, first) || say_(lang, `तह ${num(lang, s.n)}`, `Level ${s.n}`)

function StopIcon({ s }: { s: QuestStop }) {
  if (s.done) return <Check size={46} strokeWidth={3} />
  if (s.locked) return <Lock size={40} strokeWidth={2} />
  if (s.kind === 'start') return <Flag size={42} />
  if (s.kind === 'stories') return <BookOpen size={42} />
  if (s.kind === 'speed') return <Gauge size={42} />
  return <BookOpen size={42} />
}

// The trail winds: each stop sits a little left or right of centre (percent of the width).
const TRAIL = [50, 64, 70, 64, 50, 36, 30, 36]
const xOf = (i: number) => TRAIL[i % TRAIL.length]

export function QuestPath({ quest, lang, avatarUrl, numbers, today, learnerId, topInset = 0 }: {
  quest: Quest; lang: Language; avatarUrl: string; numbers: boolean; today: Today | null; learnerId: string
  /** px covered by a bar floating over the map's top: room is left for it, and centring skips it */
  topInset?: number
}) {
  const [open, setOpen] = useState<QuestStop | null>(null)
  const [shake, setShake] = useState<number | null>(null)
  const scroller = useRef<HTMLDivElement | null>(null)
  const here = useRef<HTMLDivElement | null>(null)
  const current = quest.current
  // Basecamp: the first stop that is not bigger stories (those reached early sit below it, behind the child)
  const base = Math.max(0, quest.stops.findIndex((s) => s.kind !== 'stories'))

  // open centred on the child's stop (or at the start, at the bottom), without moving the page
  useLayoutEffect(() => {
    const box = scroller.current
    if (!box) return
    const el = here.current
    if (!el) return void (box.scrollTop = box.scrollHeight)
    const a = el.getBoundingClientRect()
    const b = box.getBoundingClientRect()
    box.scrollTop += a.top + a.height / 2 - (b.top + topInset + (b.height - topInset) / 2)
  }, [quest, lang, topInset])

  const font = lang === 'ne' ? 'font-story-ne' : 'font-story-en'
  const ownPath = !!today && today.lang === lang
  const finished = ownPath && nextStep(today) === 'done'

  // the child's stop: today's reading; once done, another round (their choice); on the other
  // language's path, a story in that language outside today's plan
  const start = () => {
    if (!today || !ownPath) return go(`/read/${learnerId}/${lang}`)
    if (finished) {
      const t = nextRound(learnerId)
      if (t) go(routeOf(learnerId, t))
    } else go(routeOf(learnerId, today))
  }
  const tap = (s: QuestStop, i: number, isCurrent: boolean) => {
    if (isCurrent) start()
    else if (s.locked) {
      say(phraseUrl(lang, 'quest_locked'))
      setShake(i)
      setTimeout(() => setShake(null), 400)
    } else setOpen(s)
  }

  // drawn top-down from the far end, so the path climbs from the start at the bottom
  const order = quest.stops.map((s, i) => ({ s, i })).reverse()
  const rows: ReactNode[] = []
  // where the path is going: a stupa with prayer flags at the foot of the Himalaya, above the last stop
  const top = quest.stops.length - 1
  if (top >= 0) {
    rows.push(
      <div key="summit" aria-hidden className="relative h-28">
        <Summit className="absolute bottom-0 w-40 -translate-x-1/2" style={{ left: `${xOf(top)}%` }} />
      </div>,
      <div key="trail-summit" aria-hidden className="relative h-10">
        {[0.3, 0.65].map((t) => (
          <span key={t} className="absolute size-3 -translate-x-1/2 rounded-full bg-line-strong" style={{ left: `${xOf(top)}%`, top: `${t * 100}%` }} />
        ))}
      </div>,
    )
  }
  order.forEach(({ s, i }, k) => {
    if (k > 0) {
      rows.push(
        <div key={`trail-${i}`} aria-hidden className="relative h-24">
          {[1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6].map((t) => (
            <span key={t} className={`absolute size-3 -translate-x-1/2 rounded-full ${i < current ? 'bg-gold' : 'bg-line-strong'}`}
              style={{ left: `${xOf(i + 1) + (xOf(i) - xOf(i + 1)) * t}%`, top: `${t * 100}%` }} />
          ))}
        </div>,
      )
    }
    const isCurrent = i === current && !s.done
    const name = fullName(s, lang, i === base)
    const shown = label(s, lang, numbers, i === base)
    rows.push(
      <div key={`stop-${i}`} ref={isCurrent ? here : undefined} className="relative flex flex-col" style={{ paddingLeft: `${xOf(i)}%` }}>
        <div className="flex -translate-x-1/2 flex-col items-center gap-1">
          <button
            type="button"
            onClick={() => tap(s, i, isCurrent)}
            aria-label={isCurrent
              ? `${name}, ${say_(lang, finished ? 'अझै पढौँ' : 'आजको पढाइ', finished ? 'read more' : "today's reading")}`
              : `${name}${s.done ? say_(lang, ', सकियो', ', done') : s.locked ? say_(lang, ', बन्द', ', locked') : ''}`}
            data-tap={s.locked ? 'none' : isCurrent ? 'choose' : undefined}
            className={`relative flex items-center justify-center rounded-full border-b-4 transition-transform duration-150 active:translate-y-1 ${
              isCurrent ? 'size-36 animate-quest-pulse border-primary-hover bg-primary p-2 ring-4 ring-sun'
              : s.done ? 'size-24 border-gold-edge bg-gold text-on-sun'
              : s.locked ? 'size-24 border-line-strong bg-paper-sunken text-ink-3'
              : 'size-24 border-2 border-primary-hover bg-card text-primary' // open: bigger stories still to reach
            } ${shake === i ? 'animate-quest-shake' : ''}`}
          >
            {isCurrent ? (
              <>
                <img src={avatarUrl} alt="" className="size-full rounded-full bg-card object-cover" />
                <span aria-hidden className="absolute -bottom-1 -right-1 flex size-14 items-center justify-center rounded-full border-2 border-b-4 border-coral-edge bg-coral text-on-primary">
                  {ownPath ? <Play size={28} fill="currentColor" /> : <BookOpen size={28} />}
                </span>
              </>
            ) : (
              <>
                {/* the medal's rim: a flat inner ring, no gradient */}
                {s.done && <span aria-hidden className="absolute inset-2 rounded-full border-2 border-gold-soft" />}
                <StopIcon s={s} />
              </>
            )}
          </button>
          {isCurrent && ownPath && today && (
            // today's three steps as small pips: done = filled gold with a tick, next = sun ring, ahead = outline
            <ol aria-hidden className="m-0 mt-1 flex list-none gap-1.5 rounded-full bg-card px-2 py-1">
              {STEPS.map((st) => {
                const done = today.done.includes(st)
                const now = nextStep(today) === st
                return (
                  <li key={st} className={`flex size-5 items-center justify-center rounded-full ${
                    done ? 'bg-gold text-on-sun' : now ? 'bg-card ring-2 ring-sun' : 'border-2 border-line-strong'}`}>
                    {done && <Check size={12} strokeWidth={4} />}
                  </li>
                )
              })}
            </ol>
          )}
          {shown && <span className={`${font} whitespace-nowrap rounded-full bg-card px-3 py-0.5 text-small font-semibold text-ink-2`}>{shown}</span>}
        </div>
      </div>,
    )
  })

  return (
    <div ref={scroller} data-quest-scroll className="h-full overflow-y-auto overflow-x-hidden overscroll-contain">
      <div className="relative flex min-h-full flex-col justify-end bg-leaf-soft pb-12" style={{ paddingTop: `calc(${topInset - 132}px + ${HIMALAYA_FOOT})` }}> {/* the stupa at the foot of the range */}
        <QuestScenery topInset={topInset} />
        {/* the path keeps a phone-wide column; the scenery spans the whole screen */}
        <div className="relative mx-auto w-full max-w-story px-4">{rows}</div>
      </div>
      {open && <StopSheet stop={open} first={open === quest.stops[base]} lang={lang} onClose={() => setOpen(null)} />}
    </div>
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
function StopSheet({ stop, first, lang, onClose }: { stop: QuestStop; first: boolean; lang: Language; onClose: () => void }) {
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
          {label(stop, lang, true, first) || (lang === 'ne' ? 'सिकेका अक्षर' : 'Letters you learned')}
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
