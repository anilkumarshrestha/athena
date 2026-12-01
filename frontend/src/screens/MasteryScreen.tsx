import { ArrowLeft } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, type Language, type Learner } from '../api'
import { DotLoader } from '../components/DotLoader'
import { MasteryGrid } from '../components/MasteryGrid'
import { MathsProgress } from '../components/MathsProgress'
import { SkillGraph } from '../components/SkillGraph'
import { Stat } from '../components/Stat'
import { Tabs } from '../components/Tabs'
import { learns } from '../learner'
import { bi, nameIn } from '../ui'

type Part = 'letters' | 'next' | 'maths'

// Teacher view (DESIGN.md §7 "Mastery"): read-only. The learner's units per language, what comes
// next, and maths in detail. Settings (and deleting a learner) live in the parent view.
export function MasteryScreen({ learnerId, onBack }: { learnerId: string; onBack: () => void }) {
  const [learner, setLearner] = useState<Learner | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [lang, setLang] = useState<Language>('en')
  const [part, setPart] = useState<Part>('letters')

  useEffect(() => {
    api.learner(learnerId)
      .then((l) => {
        setLearner(l)
        if (!learns(l, 'en')) setLang('ne') // English first, unless the child reads Nepali only
      })
      .catch((e) => setError(String(e.message ?? e)))
  }, [learnerId])

  const units = learner?.units[lang] ?? []
  const mastered = units.filter((u) => u.state === 'mastered').map((u) => u.unit)
  const practicing = units.filter((u) => u.state === 'practicing').map((u) => u.unit)
  const resting = units.filter((u) => u.cooldown > 0).map((u) => u.unit)
  const recent = learner?.recent_accuracy[lang] ?? []

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-8 font-ui md:px-8">
      <button type="button" onClick={onBack} className="mb-6 flex min-h-10 items-center gap-2 text-body text-ink-2 hover:text-ink">
        <ArrowLeft size={20} strokeWidth={1.75} /> {bi('ठूला मान्छेका लागि', 'Grown-ups')}
      </button>

      {error && <p className="text-omitted">{error}</p>}
      {!learner && !error && <DotLoader />}

      {learner && (
        <>
          <h1 className="m-0 mb-1 text-display font-semibold">
            {nameIn(learner.name)}
          </h1>
          <p className="m-0 mb-4 text-body text-ink-3">{bi('शिक्षकका लागि: यो बच्चाले के जान्छ र अब के आउँछ।', 'For teachers: what this child knows and what comes next.')}</p>
          {learner.profile.demo_copy && (
            <p className="m-0 mb-4 rounded-md border border-line bg-paper-sunken px-3 py-2 text-small text-ink-2">
              {bi(
                'नमुना: यो पृष्ठमा के देखिन्छ भनेर बुझ्न बनाइएको एक हप्ता। तपाईंका आफ्नै बच्चाहरू खाली सुरु हुन्छन्।',
                'Sample data: a made-up week so you can see what this view shows. Your own children start empty.',
              )}
            </p>
          )}

          <Tabs size="sm" label={bi('भाषा', 'Language')} value={lang} onChange={setLang} className="mb-4"
            tabs={(['en', 'ne'] as const).filter((l) => learns(learner, l)).map((l) => ({ id: l, label: l === 'ne' ? bi('नेपाली', 'Nepali') : bi('अङ्ग्रेजी', 'English') }))} />

          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
            <Stat label={bi('पढाइ तह', 'Reading level')} value={`${learner.level[lang] ?? 1} / ${learner.level_max}`} />
            <Stat label={bi('गणित तह', 'Maths level')} value={`${learner.maths_level[lang] ?? 1} / ${learner.maths_level_max}`} />
            <div className="col-span-2 md:col-span-1">
              <Stat label={bi('पछिल्ला पढाइ', 'Last sessions')}
                value={<span className="text-h3">{recent.length ? recent.map((a) => `${Math.round(a * 100)}%`).join(' · ') : '—'}</span>} />
            </div>
          </div>

          <details className="mb-6 rounded-md border border-line bg-card px-4 py-3 text-body">
            <summary className="min-h-6 cursor-pointer font-semibold">{bi('एकाइ कसरी अघि बढ्छन्', 'How units move')}</summary>
            <p className="m-0 mt-2 text-ink-2">
              {bi(
                'कथाहरूमा सिकिसकेका र अभ्यास गर्दै गरेका एकाइ मात्र आउँछन्। एउटै पढाइमा दुई पटक गलत पढिएको एकाइ फेरि अभ्यासमा फर्कन्छ र अर्को कथामा आउँदैन। दुई राम्रा पढाइ (९०%+) पछि तह बढ्छ र नयाँ एकाइ थपिन्छन्: जसले बच्चालाई सबैभन्दा धेरै नयाँ शब्द पढ्न दिन्छन्, ती।',
                'Stories use mastered and practising units only. A unit read wrong twice in one session goes back to practising and sits out the next story. After two strong sessions (90%+) the level rises and new units are introduced: the ones that let the child read the most new words.',
              )}
            </p>
          </details>

          <Tabs label={bi('भाग', 'Sections')} value={part} onChange={setPart} className="mb-6" tabs={[
            { id: 'letters', label: lang === 'ne' ? bi('अक्षर', 'Letters') : bi('ध्वनि', 'Sounds') },
            { id: 'next', label: bi('अब के', 'Next up') },
            { id: 'maths', label: bi('गणित', 'Maths') },
          ]} />

          {part === 'letters' && (
            <>
              <div className="rounded-md border border-line bg-card p-4">
                <MasteryGrid lang={lang} mastered={mastered} practicing={practicing} />
              </div>
              {resting.length > 0 && (
                <p className="mt-4 font-mono text-mono text-ink-3">
                  {bi('अर्को कथामा नआउने', 'sitting out the next story')}: {resting.map((u) => u.slice(u.indexOf(':') + 1)).join(' ')}
                </p>
              )}
            </>
          )}
          {part === 'next' && <SkillGraph learnerId={learner.id} lang={lang} />}
          {part === 'maths' && <MathsProgress learnerId={learner.id} lang={lang} name={learner.name} detail />}
        </>
      )}
    </main>
  )
}
