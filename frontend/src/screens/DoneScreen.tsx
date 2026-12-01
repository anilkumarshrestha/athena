import { BookOpen, House } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, type Learner } from '../api'
import { PandaLoader, RedPanda } from '../components/RedPanda'
import { SpeakButton } from '../components/SpeakButton'
import { UnitChip } from '../components/UnitChip'
import { accentOf, buddyNe } from '../learner'
import { Celebration } from '../components/Celebration'
import { phraseUrl, say } from '../speech'
import { go } from '../nav'
import { nextRound, routeOf, todayOf } from '../today'
import { WeekDays } from '../components/WeekDays'

// DESIGN.md §6.13, the end of a round of today's reading (/done/<id>): a calm peak-end.
// "Read more" starts another round if the child wants one; the parent's limit is the only limit.
// What the child did: this week's reading days, words read, new letters. No teaser for tomorrow:
// never promise a story the planner may not make. No autoplay into more.
export function DoneScreen({ learnerId, onHome }: { learnerId: string; onHome: () => void }) {
  const [l, setL] = useState<Learner | null>(null)

  useEffect(() => {
    api.learner(learnerId).then((x) => {
      setL(x)
      const t = todayOf(x)
      setTimeout(() => say(phraseUrl(t.lang, 'done_today')), 600)
    }).catch(onHome)
  }, [learnerId, onHome])

  if (!l) return <div className="flex min-h-dvh items-center justify-center p-8"><PandaLoader /></div>
  const t = todayOf(l)
  const isNe = t.lang === 'ne'
  const font = isNe ? 'font-story-ne' : 'font-story-en'
  const lines = [phraseUrl(t.lang, 'done_today')]

  return (
    <main className="mx-auto box-content max-w-story px-4 pb-16 pt-8 md:px-8">
      <Celebration buddyPic={`/api/pictures/ne/${buddyNe(l)}`} />
      <section className="flex flex-col items-center gap-6 rounded-2xl border-2 border-b-4 border-line bg-card px-6 py-8 text-center">
        <div className="flex items-end gap-2">
          <div className={`size-28 overflow-hidden rounded-full border-4 bg-card ${accentOf(l.id).ring}`}>
            <img src={l.avatar_url} alt="" className="size-full object-cover" />
          </div>
          {/* the red panda cheers with the child (DESIGN §6.27) */}
          <RedPanda mood="cheering" size="md" label={isNe ? 'आज राम्रो पढ्यौ!' : 'Great reading today!'} />
        </div>
        <div className="flex items-center gap-3">
          <h1 className={`m-0 ${font} text-child-title font-bold`}>{isNe ? 'आज राम्रो पढ्यौ!' : 'Great reading today!'}</h1>
          <SpeakButton urls={lines} />
        </div>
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
