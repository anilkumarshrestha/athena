import { BookOpen, House } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, type Learner } from '../api'
import { DotLoader } from '../components/DotLoader'
import { SpeakButton } from '../components/SpeakButton'
import { StepDots } from '../components/TodayPath'
import { UnitChip } from '../components/UnitChip'
import { accentOf } from '../learner'
import { sfx } from '../sound'
import { learnerPhraseUrl, phraseUrl, say } from '../speech'
import { go } from '../nav'
import { nextRound, routeOf, todayOf } from '../today'
import { WeekDays } from '../components/WeekDays'
import { ANIMALS } from '../profileChoices'

// DESIGN.md §6.13, the end of a round of today's reading (/done/<id>): a calm peak-end.
// "Read more" starts another round if the child wants one; the parent's limit is the only limit.
// What the child did (words read, new letters), the buddy's goodbye, and a picture of tomorrow's
// story about their favourite animal (something to come back for, never "or you'll lose it").
// No autoplay into more: Home is the only way on, and free play is still there.
export function DoneScreen({ learnerId, onHome }: { learnerId: string; onHome: () => void }) {
  const [l, setL] = useState<Learner | null>(null)

  useEffect(() => {
    api.learner(learnerId).then((x) => {
      setL(x)
      const t = todayOf(x)
      setTimeout(sfx.sparkle, 200)
      setTimeout(() => say(phraseUrl(t.lang, 'done_today'), learnerPhraseUrl(x.id, t.lang, 'tomorrow')), 600)
    }).catch(onHome)
  }, [learnerId, onHome])

  if (!l) return <div className="p-8"><DotLoader /></div>
  const t = todayOf(l)
  const isNe = t.lang === 'ne'
  const font = isNe ? 'font-story-ne' : 'font-story-en'
  const animal = ANIMALS.find((a) => a.id === l.profile.favorite_animal) ?? ANIMALS[0]
  const lines = [phraseUrl(t.lang, 'done_today'), learnerPhraseUrl(l.id, t.lang, 'tomorrow')]

  return (
    <main className="mx-auto box-content max-w-story px-4 pb-16 pt-8 md:px-8">
      <section className="flex flex-col items-center gap-6 rounded-2xl border-2 border-b-4 border-line bg-card px-6 py-8 text-center">
        <div className={`size-28 overflow-hidden rounded-full border-4 bg-card ${accentOf(l.id).ring}`}>
          <img src={l.avatar_url} alt="" className="size-full object-cover" />
        </div>
        <div className="flex items-center gap-3">
          <h1 className={`m-0 ${font} text-child-title font-bold`}>{isNe ? 'आज राम्रो पढ्यौ!' : 'Great reading today!'}</h1>
          <SpeakButton urls={lines} />
        </div>
        <span className="text-leaf-edge"><StepDots today={t} /></span>
        {/* coming back is what counts: the days read this week (never a streak to lose) */}
        <WeekDays readAt={l.read_at ?? []} lang={t.lang} />

        {t.words > 0 && (
          <p className={`m-0 ${font} text-child-label font-semibold text-ink-2`}>
            {isNe ? `आज ${t.words} शब्द पढ्यौ!` : `You read ${t.words} words today!`}
          </p>
        )}
        {t.learned.length > 0 && (
          <div className="flex flex-col items-center gap-3">
            <p className={`m-0 ${font} text-child-label font-semibold`}>{isNe ? 'नयाँ अक्षर! पढ्न सक्छौ।' : 'New letters you can read!'}</p>
            <div className="flex flex-wrap justify-center gap-3">
              {t.learned.map((u) => <UnitChip key={u} unit={u} state="mastered" size="lg" lang={t.lang} changed="promoted" />)}
            </div>
          </div>
        )}

        {/* tomorrow: something to come back for */}
        <div className="flex w-full items-center gap-4 rounded-2xl border-2 border-dashed border-line-strong px-4 py-3 text-left">
          {animal.pic && <img src={animal.pic} alt="" className="size-20 shrink-0 rounded-xl object-cover" />}
          <p className={`m-0 ${font} text-child-label font-semibold`}>
            {isNe ? `भोलि ${animal.ne}को कथा हेर्छौ है त!` : `Tomorrow: a story about your ${animal.en.toLowerCase()}!`}
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          {/* more is the child's choice, never autoplay; the parent's time limit is the only limit */}
          <button type="button" onClick={() => { const n = nextRound(l.id); if (n) go(routeOf(l.id, n)) }}
            className="flex min-h-tap-core items-center gap-2 rounded-2xl border-2 border-b-4 border-primary-hover bg-primary px-6 text-child-label font-bold text-on-primary active:translate-y-1">
            <BookOpen size={28} /> <span className={font}>{isNe ? 'अझै पढौँ' : 'Read more'}</span>
          </button>
          <button type="button" onClick={onHome} data-tap="nav"
            className="flex min-h-tap-core items-center gap-2 rounded-2xl border-2 border-b-4 border-line-strong bg-card px-6 text-child-label font-bold text-ink active:translate-y-1">
            <House size={28} /> <span className={font}>{isNe ? 'घर' : 'Home'}</span>
          </button>
        </div>
      </section>
    </main>
  )
}
