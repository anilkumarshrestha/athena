import { ArrowLeftRight, Gamepad2, VolumeX } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { markPictureHintSeen, PictureHint, pictureHintSeen } from '../components/PictureHint'
import { api, type Language, type Learner, type Quest } from '../api'
import { PandaLoader } from '../components/RedPanda'
import { LevelStars } from '../components/LevelStars'
import { QuestPath } from '../components/QuestPath'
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
  const [hint, setHint] = useState(() => !pictureHintSeen())
  const closeHint = () => (markPictureHintSeen(), setHint(false))
  const [quest, setQuest] = useState<Quest | null>(null)
  // the floating top bar's height: the map leaves this much room above its first stop
  const bar = useRef<HTMLDivElement | null>(null)
  const [barH, setBarH] = useState(0)
  useLayoutEffect(() => {
    const el = bar.current
    if (!el) return
    const ro = new ResizeObserver(() => setBarH(el.getBoundingClientRect().bottom))
    ro.observe(el)
    return () => ro.disconnect()
  }, [l])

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
  if (!l || !lang) return <div className="flex min-h-dvh items-center justify-center p-8"><PandaLoader /></div>

  const a = accentOf(l.id)
  const goal = goalOf(l)
  const langs = (['ne', 'en'] as const).filter((x) => learns(l, x))

  return (
    // one screen, never scrolls: the map fills it edge to edge and is the only thing that scrolls;
    // the child's bar floats over its top
    <main className="relative h-dvh overflow-hidden">
      {quest ? (
        <QuestPath quest={quest} lang={lang} avatarUrl={l.avatar_url} numbers={showsLevelNumbers(l)} today={todayOf(l)} learnerId={l.id} topInset={barH} />
      ) : (
        <div className="p-8 pt-40"><PandaLoader /></div>
      )}

      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 px-3 pt-3 md:px-8">
      <div ref={bar} className="mx-auto max-w-story">
      <div className="pointer-events-auto flex flex-col gap-2 rounded-2xl border-2 border-line bg-card p-2 shadow-float">
      <header className="flex items-center gap-3">
        {/* The child's own picture, top-left (UX_AUDIT §8.1). Changing who reads goes through the
            grown-up gate, so siblings don't read on each other's profile. */}
        <button type="button" onClick={() => (closeHint(), onSwitch())} aria-label={bi('अर्को पढ्ने (ठूला मान्छे)', 'Change reader (grown-ups)')}
          className={`relative size-tap-core shrink-0 rounded-full border-4 bg-card ${a.ring}`}>
          <span className="block size-full overflow-hidden rounded-full">
            <img src={l.avatar_url} alt="" className="size-full object-cover" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
          </span>
          {/* ⇄: a grown-up can see the picture does something (change reader, through the gate) */}
          <span aria-hidden className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full border border-line-strong bg-card text-ink-2">
            <ArrowLeftRight size={14} strokeWidth={2.5} />
          </span>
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
        {/* everything else (free play): one round button, top right, an icon only (pre-readers
            can't read "Play"); sky, not coral, so the only coral on screen is the child's stop */}
        <a href={`/play/${l.id}`} aria-label={homeLang(l) === 'en' ? 'Play' : 'खेल'}
          className="flex size-tap-core shrink-0 items-center justify-center rounded-full border-2 border-b-4 border-sky-edge bg-sky text-on-primary active:translate-y-1">
          <Gamepad2 size={36} />
        </a>
      </header>
      {/* once per device: where the grown-ups' way is. Right under the picture, above the language
          switch, so its point lands on the picture whatever is below */}
      {hint && <PictureHint onDone={closeHint} />}


      {/* a child learning both languages: one path each */}
      {langs.length > 1 && (
        <div role="tablist" className="grid grid-cols-2 gap-2 rounded-2xl bg-paper-sunken p-1">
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
        <p className={`m-0 flex items-center justify-center gap-2 rounded-2xl bg-sun-soft px-4 py-3 ${newStar.lang === 'ne' ? 'font-story-ne' : 'font-story-en'} text-child-label font-bold`}>
          <LevelStars level={newStar.stars} size={20} /> {newStar.lang === 'ne' ? 'गणितमा नयाँ तारा!' : 'A new maths star!'}
        </p>
      )}

      </div>
      </div>
      </div>
    </main>
  )
}
