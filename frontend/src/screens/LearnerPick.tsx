import { ArrowLeft, Lock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, type Learner } from '../api'
import { PandaLoader } from '../components/RedPanda'
import { JoinFamily } from '../components/FamilyCode'
import { SpeakButton } from '../components/SpeakButton'
import { StageBadge } from '../components/StageBadge'
import { phraseUrl, useSayOnShow } from '../speech'
import { accentOf, goalOf, learns, openOn } from '../learner'
import { back, go } from '../nav'
import { UiLangSwitch } from '../components/UiLangSwitch'
import { bi, uiLang } from '../ui'

// "Who's reading today?": one big tile per child, found by their picture without reading.
// mode "open" (/app): opening the app goes straight to the last child on this device (or the
//   only child); the picker shows only on a new device or a shared one (UX_AUDIT §8.1).
// mode "switch" (/switch, behind the grown-up gate): a grown-up changes who is reading.
// Grown-up things (parent and teacher views, sound, shared device) live behind "For grown-ups".

export function LearnerPick({ mode = 'open' }: { mode?: 'open' | 'switch' }) {
  const [learners, setLearners] = useState<Learner[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .learners()
      .then((ls) => {
        const id = mode === 'open' ? openOn(ls) : null
        if (id) go(`/child/${id}`, true) // replace: Back doesn't bounce through the picker
        else setLearners(ls)
      })
      .catch((e) => setError(String(e.message ?? e)))
  }, [mode])

  const who = phraseUrl(uiLang() === 'en' ? 'en' : 'ne', 'who_reading')
  // only when the picker really shows, and only to a child: a grown-up switching is not read to
  useSayOnShow(mode === 'open' && learners && learners.length > 0 && who)

  return (
    <main className="mx-auto box-content max-w-[960px] px-4 py-10 md:px-8">
      <header className="mb-8 flex flex-wrap items-center gap-3">
        {mode === 'switch' && (
          <button type="button" onClick={() => back('/app')} aria-label={bi('पछाडि', 'Back')}
            className="flex size-tap-core shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-paper-sunken">
            <ArrowLeft size={32} strokeWidth={1.75} />
          </button>
        )}
        <svg viewBox="0 0 32 32" className="size-10" aria-hidden>
          <path d="M8 25 16 6l8 19M11.5 18h9" fill="none" className="stroke-crimson" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-child-title font-semibold">Athena</span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <UiLangSwitch />
          {mode === 'switch' && (
            <a href="/grownups" className="flex min-h-tap items-center gap-2 rounded-full border border-line-strong bg-card px-4 text-body text-ink-2 hover:bg-paper-sunken">
              <Lock size={16} /> {bi('ठूला मान्छेका लागि', 'For grown-ups')}
            </a>
          )}
        </div>
      </header>

      <div className="mb-6 flex items-center gap-3">
        <h1 className="m-0 font-story-ne text-child-title font-bold">
          {uiLang() === 'en' ? <span className="font-story-en">Who's reading today?</span> : <>आज को पढ्छ? <span className="font-story-en text-child-label font-semibold text-ink-3">· Who's reading today?</span></>}
        </h1>
        {mode === 'open' && <SpeakButton urls={[who]} />}
      </div>

      {error && <p className="text-omitted">{error}</p>}
      {!learners && !error && <PandaLoader />}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {learners?.map((l) => {
          const a = accentOf(l.id)
          const goal = goalOf(l)
          return (
            <a key={l.id} href={`/child/${l.id}`}
              className={`flex flex-col items-center gap-2 rounded-2xl border-2 border-b-4 p-4 text-center transition-transform duration-150 active:translate-y-1 ${a.tile}`}>
              <div className={`size-28 overflow-hidden rounded-full border-4 bg-card ${a.ring}`}>
                <img src={l.avatar_url} alt="" className="size-full object-cover" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
              </div>
              {/* the name the visitor reads first: English in the English interface or for an English-only child */}
              {uiLang() === 'en' || l.profile.languages === 'en' ? (
                <>
                  <span className="font-story-en text-child-title font-bold leading-tight">{l.name.en}</span>
                  <span className="-mt-2 font-story-ne text-body text-ink-2">{l.name.ne}</span>
                </>
              ) : (
                <>
                  <span className="font-story-ne text-child-title font-bold leading-tight">{l.name.ne}</span>
                  <span className="-mt-2 font-story-en text-body text-ink-2">{l.name.en}</span>
                </>
              )}
              <span className="flex flex-wrap justify-center gap-1">
                {(['ne', 'en'] as const).filter((x) => learns(l, x)).map((x) => (
                  <span key={x} className="inline-flex items-center gap-1 rounded-full bg-card px-2 py-0.5 text-caption font-semibold text-ink-2">
                    {x === 'ne' ? 'ने' : 'EN'} <StageBadge stage={l.stage[x]} lang={x} className="border-0 px-0 py-0" />
                  </span>
                ))}
              </span>
              {/* today's goal: bar + numbers (not colour alone) */}
              <span className="flex w-full items-center gap-2" aria-label="Today's reading goal">
                <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-card">
                  <span className="block h-full rounded-full bg-leaf" style={{ width: `${Math.min(100, (l.used_today / goal) * 100)}%` }} />
                </span>
                <span className="font-mono text-caption tabular-nums text-ink-2">
                  {l.used_today >= goal ? '✓ ' : ''}{Math.min(l.used_today, goal)}/{goal}
                </span>
              </span>
            </a>
          )
        })}
        <a href="/new"
          className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-primary bg-card text-primary transition-colors duration-150 hover:bg-primary-soft">
          {uiLang() === 'en' ? (
            <span className="font-story-en text-child-title font-bold">+ Add a learner</span>
          ) : (
            <>
              <span className="font-story-ne text-child-title font-bold">+ नयाँ साथी</span>
              <span className="text-body text-ink-3">Add a learner</span>
            </>
          )}
        </a>
      </div>
      <div className="mt-10 flex flex-col items-center gap-4">
        <JoinFamily />
        {/* a quiet text link for grown-ups (NN/g): not a button a child is drawn to */}
        {mode === 'open' && (
          <a href="/grownups" className="flex min-h-10 items-center gap-1 text-small text-ink-3 underline underline-offset-4 hover:text-ink-2">
            <Lock size={14} /> {bi('ठूला मान्छेका लागि', 'For grown-ups')}
          </a>
        )}
      </div>
    </main>
  )
}
