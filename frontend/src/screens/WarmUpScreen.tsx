import { ArrowLeft, Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, type Language, type Learner } from '../api'
import { PandaLoader } from '../components/RedPanda'
import { SpeakButton } from '../components/SpeakButton'
import { StepDots } from '../components/TodayPath'
import { WarmUpTiles, warmUpUnits } from '../components/StoryWait'
import { go } from '../nav'
import { phraseUrl, useSayOnShow } from '../speech'
import { markDone, routeOf, todayOf } from '../today'

// Today's reading, step 1 (/warmup/<id>/<lang>): a minute with the letters being learned, tap to
// hear "क, कागको क", then "I'm ready!" on to the story. A child with nothing to warm up yet goes
// straight on.
export function WarmUpScreen({ learnerId, lang, onBack }: { learnerId: string; lang: Language; onBack: () => void }) {
  const [l, setL] = useState<Learner | null>(null)
  const isNe = lang === 'ne'
  const font = isNe ? 'font-story-ne' : 'font-story-en'
  const line = phraseUrl(lang, 'warm_up')

  const ready = () => {
    markDone(learnerId, 'warmup')
    if (l) go(routeOf(learnerId, todayOf(l)), true)
  }

  useEffect(() => {
    api.learner(learnerId).then((x) => {
      todayOf(x) // make sure today's plan exists
      if (warmUpUnits(x.units[lang] ?? []).length === 0) {
        markDone(learnerId, 'warmup') // nothing to warm up with yet
        go(routeOf(learnerId, todayOf(x)), true)
      } else setL(x)
    }).catch(onBack)
  }, [learnerId, lang, onBack])
  useSayOnShow(l && line)

  if (!l) return <div className="flex min-h-dvh items-center justify-center p-8"><PandaLoader /></div>
  return (
    <main className="mx-auto box-content max-w-story px-4 pb-16 pt-4 md:px-8">
      <div className="mb-4 flex items-center justify-between">
        <button type="button" onClick={onBack} aria-label="Back" className="flex size-tap-core items-center justify-center rounded-full text-ink-2 hover:bg-paper-sunken">
          <ArrowLeft size={32} strokeWidth={1.75} />
        </button>
        <span className="text-primary"><StepDots today={todayOf(l)} size="sm" /></span>
      </div>
      <section className="flex flex-col items-center gap-6 rounded-2xl border-2 border-b-4 border-line bg-card px-6 py-8 text-center">
        <div className="flex items-center gap-3">
          <p className={`m-0 ${font} text-child-title font-bold`}>{isNe ? 'तयार हुऔँ! अक्षर छोएर सुन्नुस्।' : 'Warm up! Tap a sound to hear it.'}</p>
          <SpeakButton urls={[line]} />
        </div>
        <WarmUpTiles lang={lang} units={l.units[lang] ?? []} />
        <button type="button" onClick={ready}
          className="flex min-h-tap-core items-center gap-2 rounded-2xl border-2 border-b-4 border-primary-hover bg-primary px-8 text-child-label font-bold text-on-primary active:translate-y-1">
          <Check size={28} strokeWidth={2.5} /> <span className={font}>{isNe ? 'म तयार छु!' : "I'm ready!"}</span>
        </button>
      </section>
    </main>
  )
}
