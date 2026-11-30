import { ArrowLeft, BookOpen, Calculator } from 'lucide-react'
import { ClapIcon } from '../components/ClapIcon'
import { useEffect, useState, type ReactNode } from 'react'
import { api, type Learner } from '../api'
import { DotLoader } from '../components/DotLoader'
import { LevelStars } from '../components/LevelStars'
import { GrownUpsButton } from '../components/GrownUpsButton'
import { SpeakButton } from '../components/SpeakButton'
import { StageBadge } from '../components/StageBadge'
import { accentOf, buddyEn, buddyNe, learns, showsLevelNumbers } from '../learner'
import { phraseUrl, useSayOnShow } from '../speech'
import { uiLang } from '../ui'

// Free play (/play/<id>): everything outside today's reading, one tap from the quest home.
// Read another story, maths, clap the word, teach the buddy, each in the languages they learn.

function Tile({ href, children, className = '' }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href}
      className={`flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-b-4 p-4 text-center transition-transform duration-150 active:translate-y-1 ${className}`}>
      {children}
    </a>
  )
}

export function PlayScreen({ learnerId, onBack }: { learnerId: string; onBack: () => void }) {
  const [l, setL] = useState<Learner | null>(null)
  useEffect(() => {
    api.learner(learnerId).then(setL).catch(onBack)
  }, [learnerId, onBack])
  const lang = l && (uiLang() === 'en' || l.profile.languages === 'en') ? 'en' : 'ne'
  const line = phraseUrl(lang, 'play_title')
  useSayOnShow(l && line)
  if (!l) return <div className="p-8"><DotLoader /></div>

  const a = accentOf(l.id)
  const langs = (['ne', 'en'] as const).filter((x) => learns(l, x))
  const font = (x: 'ne' | 'en') => (x === 'ne' ? 'font-story-ne' : 'font-story-en')
  return (
    <main className="mx-auto box-content max-w-story px-4 pb-16 pt-4 md:px-8">
      <div className="mb-6 flex items-center gap-3">
        <button type="button" onClick={onBack} aria-label="Back" className="flex size-tap-core shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-paper-sunken">
          <ArrowLeft size={32} strokeWidth={1.75} />
        </button>
        <h1 className={`m-0 flex-1 ${font(lang)} text-child-title font-bold`}>{lang === 'ne' ? 'हामी के खेल्ने त?' : 'What shall we play?'}</h1>
        <SpeakButton urls={[line]} />
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {langs.map((x) => (
          <Tile key={`read-${x}`} href={`/read/${l.id}/${x}`} className={a.btn}>
            <BookOpen size={30} />
            <span className={`${font(x)} text-child-label font-bold`}>{x === 'ne' ? 'नेपाली' : 'English'}</span>
            {showsLevelNumbers(l) && <span className="rounded-full bg-card px-2 py-0.5 text-small text-ink"><StageBadge stage={l.stage[x]} lang={x} className="border-0 px-0 py-0" /></span>}
          </Tile>
        ))}
        {l.controls.maths !== false && langs.map((x) => (
          <Tile key={`maths-${x}`} href={`/maths/${l.id}/${x}`} className="border-line-strong bg-card text-ink">
            <Calculator size={30} className="text-primary" />
            <span className={`${font(x)} text-child-label font-bold`}>{x === 'ne' ? 'गणित' : 'Maths'}</span>
            <LevelStars level={l.maths_level[x] ?? 1} size={16} />
          </Tile>
        ))}
        {langs.map((x) => (
          <Tile key={`clap-${x}`} href={`/clap/${l.id}/${x}`} className="border-coral-edge bg-coral-soft text-ink">
            <ClapIcon size={30} className="text-coral-edge" />
            <span className={`${font(x)} text-child-label font-bold`}>{x === 'ne' ? 'शब्दमा ताली' : 'Clap the word'}</span>
          </Tile>
        ))}
        {l.controls.teach !== false && langs.map((x) => (
          <Tile key={`teach-${x}`} href={`/teach/${l.id}/${x}`} className="border-sun-edge bg-sun-soft text-ink">
            <img src={`/api/pictures/ne/${buddyNe(l)}`} alt="" className="size-12 rounded-full object-cover" />
            <span className={`${font(x)} text-body font-bold`}>{x === 'ne' ? `${buddyNe(l)}लाई सिकाऊ` : `Teach the ${buddyEn(l)}`}</span>
          </Tile>
        ))}
      </div>
      <div className="mt-8"><GrownUpsButton /></div>
    </main>
  )
}
