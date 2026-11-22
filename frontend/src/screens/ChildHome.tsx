import { BookOpen, Calculator, Drum, VolumeX } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { api, type Learner } from '../api'
import { DotLoader } from '../components/DotLoader'
import { StageBadge } from '../components/StageBadge'
import { TodayPath } from '../components/TodayPath'
import { MapStrip } from '../components/LetterMap'
import { todayOf } from '../today'
import { LevelStars } from '../components/LevelStars'
import { accentOf, buddyEn, buddyNe, gainedStar, goalOf, learns, setLastLearner, showsLevelNumbers } from '../learner'
import { sfx, soundOn } from '../sound'
import { learnerPhraseUrl, say } from '../speech'
import { bi, uiLang } from '../ui'

// One child's home (/child/<id>): only their things. Big picture tiles for each activity in
// the languages they learn, with their stars; today's goal; a star gained since last time is
// celebrated once. Every activity comes back here.

function Tile({ href, children, className = '' }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href}
      className={`flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-b-4 p-4 text-center transition-transform duration-150 active:translate-y-1 ${className}`}>
      {children}
    </a>
  )
}

const greeted = new Set<string>() // per page load: a fresh opening of the app greets again
const homeLang = (l: Learner) => (uiLang() === 'en' || l.profile.languages === 'en' ? 'en' : 'ne')

export function ChildHome({ learnerId, onSwitch }: { learnerId: string; onSwitch: () => void }) {
  const [l, setL] = useState<Learner | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [newStar, setNewStar] = useState<{ lang: 'ne' | 'en'; stars: number } | null>(null)

  useEffect(() => {
    api.warm(learnerId).catch(() => {}) // a story ready in each language before the child taps
    api
      .learner(learnerId)
      .then((x) => {
        setL(x)
        setLastLearner(x.id) // this device opens on this child next time
        // "Hi Sita! Ready to read?": once per opening of the app, so a child who can't read knows
        // from the voice (and their picture) that this is their own home
        if (!greeted.has(x.id)) {
          greeted.add(x.id)
          say(learnerPhraseUrl(x.id, homeLang(x), 'greet'))
        }
        const star = gainedStar(x)
        if (star) {
          setNewStar(star)
          setTimeout(sfx.sparkle, 400)
        }
      })
      .catch((e) => setError(String(e.message ?? e)))
  }, [learnerId])

  if (error) return <p className="p-8 text-omitted">{error}</p>
  if (!l) return <div className="p-8"><DotLoader /></div>

  const a = accentOf(l.id)
  const goal = goalOf(l)
  const langs = (['ne', 'en'] as const).filter((x) => learns(l, x))

  return (
    <main className="mx-auto box-content max-w-story px-4 pb-16 pt-4 md:px-8">
      <header className="mb-6 flex items-center gap-3">
        {/* The child's own picture, top-left (UX_AUDIT §8.1). Changing who reads goes through the
            grown-up gate, so siblings don't read on each other's profile. */}
        <button type="button" onClick={onSwitch} aria-label={bi('अर्को पढ्ने (ठूला मान्छे)', 'Change reader (grown-ups)')}
          className={`size-tap-core shrink-0 overflow-hidden rounded-full border-4 bg-card ${a.ring}`}>
          <img src={l.avatar_url} alt="" className="size-full object-cover" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <div className={`${homeLang(l) === 'en' ? 'font-story-en' : 'font-story-ne'} text-child-title font-bold leading-tight`}>
              {homeLang(l) === 'en' ? l.name.en : l.name.ne}
            </div>
            {/* tap sounds are off on this device (speech still plays): say so, not just silence */}
            {!soundOn() && <VolumeX size={20} className="text-ink-3" aria-label={bi('थिच्दाको आवाज बन्द', 'Tap sounds off')} />}
          </div>
          <div className="flex items-center gap-2" aria-label="Today's reading goal">
            <div className="h-3 flex-1 overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full bg-leaf" style={{ width: `${Math.min(100, (l.used_today / goal) * 100)}%` }} />
            </div>
            <span className="font-mono text-caption tabular-nums text-ink-2">
              {l.used_today >= goal ? '✓ ' : ''}{Math.min(l.used_today, goal)}/{goal} min
            </span>
          </div>
        </div>
      </header>

      {newStar && (
        <p className={`m-0 mb-4 flex items-center justify-center gap-2 rounded-2xl bg-sun-soft px-4 py-3 ${newStar.lang === 'ne' ? 'font-story-ne' : 'font-story-en'} text-child-label font-bold`}>
          <LevelStars level={newStar.stars} size={20} /> {newStar.lang === 'ne' ? 'गणितमा नयाँ तारा!' : 'A new maths star!'}
        </p>
      )}

      {/* Today's reading: the one big thing to do (UX_AUDIT §8.2). Free play is below it. */}
      <div className="mb-8">
        <TodayPath learnerId={l.id} today={todayOf(l)} />
      </div>

      {/* where they are: the Letter Map, one strip per language (UX_AUDIT §5) */}
      <div className="mb-8 flex flex-col gap-3">
        {langs.map((x) => <MapStrip key={x} learnerId={l.id} lang={x} numbers={showsLevelNumbers(l)} />)}
      </div>

      {/* free play: every activity, each in the language it's in */}
      <p className={`m-0 mb-3 ${homeLang(l) === 'en' ? 'font-story-en' : 'font-story-ne'} text-child-label font-semibold text-ink-2`}>
        {homeLang(l) === 'en' ? 'Play more' : 'अझै खेल'}
      </p>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {langs.map((x) => (
          <Tile key={`read-${x}`} href={`/read/${l.id}/${x}`} className={a.btn}>
            <BookOpen size={30} />
            <span className={`${x === 'ne' ? 'font-story-ne' : 'font-story-en'} text-child-label font-bold`}>{x === 'ne' ? 'नेपाली' : 'English'}</span>
            {showsLevelNumbers(l) && <span className="rounded-full bg-card px-2 py-0.5 text-small text-ink"><StageBadge stage={l.stage[x]} lang={x} className="border-0 px-0 py-0" /></span>}
          </Tile>
        ))}
        {l.controls.maths !== false && langs.map((x) => (
          <Tile key={`maths-${x}`} href={`/maths/${l.id}/${x}`} className="border-line-strong bg-card text-ink">
            <Calculator size={30} className="text-primary" />
            <span className={`${x === 'ne' ? 'font-story-ne' : 'font-story-en'} text-child-label font-bold`}>{x === 'ne' ? 'गणित' : 'Maths'}</span>
            <LevelStars level={l.maths_level[x] ?? 1} size={16} />
          </Tile>
        ))}
        {langs.map((x) => (
          <Tile key={`clap-${x}`} href={`/clap/${l.id}/${x}`} className="border-coral-edge bg-coral-soft text-ink">
            <Drum size={30} className="text-coral-edge" />
            <span className={`${x === 'ne' ? 'font-story-ne' : 'font-story-en'} text-child-label font-bold`}>{x === 'ne' ? 'शब्दमा ताली' : 'Clap the word'}</span>
          </Tile>
        ))}
        {l.controls.teach !== false && langs.map((x) => (
          <Tile key={`teach-${x}`} href={`/teach/${l.id}/${x}`} className="border-sun-edge bg-sun-soft text-ink">
            <img src={`/api/pictures/ne/${buddyNe(l)}`} alt="" className="size-12 rounded-full object-cover" />
            <span className={`${x === 'ne' ? 'font-story-ne' : 'font-story-en'} text-body font-bold`}>
              {x === 'ne' ? `${buddyNe(l)}लाई सिकाऊ` : `Teach the ${buddyEn(l)}`}
            </span>
          </Tile>
        ))}
      </div>
    </main>
  )
}
