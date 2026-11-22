import { ArrowLeft, ChartColumn, Check, GraduationCap, Tablet, Users, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, type Learner } from '../api'
import { DotLoader } from '../components/DotLoader'
import { FamilyCode } from '../components/FamilyCode'
import { StageBadge } from '../components/StageBadge'
import { knownCount } from '../components/LevelStars'
import { accentOf, learns, setSharedDevice, sharedDevice } from '../learner'
import { setSoundOn, soundOn } from '../sound'
import { bi } from '../ui'
import { UiLangSwitch } from '../components/UiLangSwitch'

// For grown-ups (/grownups, behind the grown-up question): every child's parent view and
// teacher view in one place, plus the account (Google sign-in) and the family code. Kept off
// the children's screens so a child never wanders into them.

export function GrownUps({ onBack }: { onBack: () => void }) {
  const [learners, setLearners] = useState<Learner[] | null>(null)
  useEffect(() => {
    api.learners().then(setLearners).catch(() => setLearners([]))
  }, [])

  return (
    <main className="mx-auto max-w-[960px] px-4 py-8 font-ui md:px-8">
      <div className="mb-6 flex items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="flex items-center gap-2 text-body text-ink-2 hover:text-ink">
          <ArrowLeft size={20} strokeWidth={1.75} /> {bi('पछाडि', 'Back')}
        </button>
        <UiLangSwitch />
      </div>
      <h1 className="m-0 mb-1 text-display font-semibold">{bi("ठूला मान्छेका लागि", "For grown-ups")}</h1>
      <p className="m-0 mb-6 text-body text-ink-3">How each child is doing, what to practise at home, and your account.</p>

      {!learners ? <DotLoader /> : (
        <ul className="m-0 mb-8 grid list-none gap-3 p-0">
          {learners.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-4 rounded-md border border-line bg-card p-4">
              <div className={`size-14 shrink-0 overflow-hidden rounded-full border-4 ${accentOf(l.id).ring}`}>
                <img src={l.avatar_url} alt="" className="size-full object-cover" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-h3 font-semibold">
                  <span className="font-story-ne">{l.name.ne}</span> <span className="text-ink-3">· {l.name.en}</span>
                  {l.profile.demo_copy && <span className="ml-2 rounded-full bg-paper-sunken px-2 py-0.5 text-caption text-ink-3">sample data</span>}
                </div>
                <div className="flex flex-wrap gap-x-4 text-small text-ink-2">
                  {(['ne', 'en'] as const).filter((x) => learns(l, x)).map((x) => (
                    <span key={x} className="inline-flex items-center gap-1">
                      {x === 'ne' ? 'Nepali' : 'English'} <StageBadge stage={l.stage[x]} lang={x} className="text-caption" />
                      {knownCount(l, x)} {x === 'ne' ? 'letters' : 'sounds'}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <a href={`/parent/${l.id}`} className="flex min-h-11 items-center gap-2 rounded-lg border border-line-strong px-3 text-body hover:bg-paper-sunken">
                  <ChartColumn size={18} /> Parent view
                </a>
                <a href={`/mastery/${l.id}`} className="flex min-h-11 items-center gap-2 rounded-lg border border-line-strong px-3 text-body hover:bg-paper-sunken">
                  <GraduationCap size={18} /> Teacher view
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}

      <FamilyCode />
      <DeviceSettings />
    </main>
  )
}

// Settings that belong to this phone or tablet, not to a child.
function DeviceSettings() {
  const [sound, setSound] = useState(soundOn())
  const [shared, setShared] = useState(sharedDevice())
  const row = 'flex min-h-11 items-center gap-3 rounded-md border px-3 text-body'
  const on = 'border-primary bg-primary-soft text-primary'
  const off = 'border-line-strong text-ink-2 hover:bg-paper-sunken'
  return (
    <section className="rounded-md border border-line bg-card p-4">
      <h2 className="m-0 mb-3 flex items-center gap-2 text-h2 font-semibold"><Tablet size={20} /> {bi('यो उपकरण', 'This device')}</h2>
      <div className="flex flex-col gap-2">
        <button type="button" aria-pressed={sound} className={`${row} ${sound ? on : off}`}
          onClick={() => (setSoundOn(!sound), setSound(!sound))}>
          {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
          {sound ? bi('आवाज खुला', 'Sounds on') : bi('आवाज बन्द', 'Sounds off')}
          <span className="text-small text-ink-3">{bi('(थिच्दाको आवाज; बोली सधैँ सुनिन्छ)', '(tap sounds; speech always plays)')}</span>
        </button>
        <button type="button" aria-pressed={shared} className={`${row} ${shared ? on : off}`}
          onClick={() => (setSharedDevice(!shared), setShared(!shared))}>
          {shared ? <Check size={18} /> : <Users size={18} />}
          {bi('साझा उपकरण: हरेक पटक को पढ्दै छ भनेर सोध्ने', "Shared device: ask who's reading each time")}
        </button>
        <p className="m-0 text-small text-ink-3">
          {bi(
            'बन्द हुँदा, यो उपकरण अन्तिम पटक पढेको बच्चामै खुल्छ। बच्चा बदल्न उसको चित्र थिच्नुहोस्।',
            "When off, this device opens on the child who read last. To change child, tap their picture.",
          )}
        </p>
      </div>
    </section>
  )
}
