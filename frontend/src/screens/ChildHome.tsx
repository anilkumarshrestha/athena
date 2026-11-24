import { Gamepad2, VolumeX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, type Language, type Learner, type Quest } from '../api'
import { DotLoader } from '../components/DotLoader'
import { LevelStars } from '../components/LevelStars'
import { QuestPath } from '../components/QuestPath'
import { WeekDays } from '../components/WeekDays'
import { accentOf, gainedStar, goalOf, learns, setLastLearner, showsLevelNumbers } from '../learner'
import { sfx, soundOn } from '../sound'
import { learnerPhraseUrl, say } from '../speech'
import { todayOf } from '../today'
import { bi, uiLang } from '../ui'

// One child's home (/child/<id>): their quest (UX_AUDIT §8, DESIGN.md §6.14). One screen, one
// thing to do: the path climbs from where they started, their current stop is today's reading,
// locked stops lie ahead. Everything else is behind one Play button. A child learning both
// languages switches paths at the top. A star gained since last time is celebrated once.

const greeted = new Set<string>() // per page load: a fresh opening of the app greets again
const homeLang = (l: Learner) => (uiLang() === 'en' || l.profile.languages === 'en' ? 'en' : 'ne')

export function ChildHome({ learnerId, onSwitch }: { learnerId: string; onSwitch: () => void }) {
  const [l, setL] = useState<Learner | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [newStar, setNewStar] = useState<{ lang: 'ne' | 'en'; stars: number } | null>(null)
  const [lang, setLang] = useState<Language | null>(null)
  const [quest, setQuest] = useState<Quest | null>(null)

  useEffect(() => {
    api.warm(learnerId).catch(() => {}) // a story ready in each language before the child taps
    api
      .learner(learnerId)
      .then((x) => {
        setL(x)
        setLang(todayOf(x).lang) // the path of today's language first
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

  useEffect(() => {
    if (!lang) return
    api.quest(learnerId, lang).then(setQuest).catch((e) => setError(String(e.message ?? e)))
  }, [learnerId, lang])

  if (error) return <p className="p-8 text-omitted">{error}</p>
  if (!l || !lang) return <div className="p-8"><DotLoader /></div>

  const a = accentOf(l.id)
  const goal = goalOf(l)
  const langs = (['ne', 'en'] as const).filter((x) => learns(l, x))

  return (
    // one screen, never scrolls: the top stays put and only the quest map scrolls under it
    <div className="flex h-dvh flex-col overflow-hidden px-4 pb-4 pt-4 md:px-8">
    <main className="mx-auto flex min-h-0 w-full max-w-story flex-1 flex-col">
      <header className="mb-3 flex shrink-0 items-center gap-3">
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

      {/* the days they read this week: coming back is rewarded, nothing is ever lost */}
      <div className="mb-3 flex shrink-0 justify-center"><WeekDays readAt={l.read_at ?? []} lang={homeLang(l)} size="sm" /></div>

      {/* a child learning both languages: one path each */}
      {langs.length > 1 && (
        <div role="tablist" className="mb-3 grid shrink-0 grid-cols-2 gap-2 rounded-2xl bg-paper-sunken p-1">
          {langs.map((x) => (
            <button key={x} type="button" role="tab" aria-selected={lang === x} onClick={() => setLang(x)}
              className={`min-h-tap rounded-xl text-child-label font-bold ${x === 'ne' ? 'font-story-ne' : 'font-story-en'} ${
                lang === x ? 'border-2 border-b-4 border-primary-hover bg-card text-primary' : 'text-ink-2'}`}>
              {x === 'ne' ? 'नेपाली' : 'English'}
            </button>
          ))}
        </div>
      )}

      {newStar && (
        <p className={`m-0 mb-3 flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-sun-soft px-4 py-3 ${newStar.lang === 'ne' ? 'font-story-ne' : 'font-story-en'} text-child-label font-bold`}>
          <LevelStars level={newStar.stars} size={20} /> {newStar.lang === 'ne' ? 'गणितमा नयाँ तारा!' : 'A new maths star!'}
        </p>
      )}

      <div className="relative min-h-0 flex-1">
        {quest ? (
          <QuestPath quest={quest} lang={lang} avatarUrl={l.avatar_url} numbers={showsLevelNumbers(l)} today={todayOf(l)} learnerId={l.id} />
        ) : (
          <DotLoader />
        )}

        {/* everything else: one button, always in reach, floating over the map */}
        <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
        <a href={`/play/${l.id}`}
          className="pointer-events-auto flex min-h-tap-core items-center gap-3 rounded-full border-2 border-b-4 border-coral-edge bg-coral px-8 text-child-label font-bold text-on-primary shadow-float active:translate-y-1">
          <Gamepad2 size={30} /> <span className={homeLang(l) === 'en' ? 'font-story-en' : 'font-story-ne'}>{homeLang(l) === 'en' ? 'Play' : 'खेल'}</span>
        </a>
        </div>
      </div>
    </main>
    </div>
  )
}
