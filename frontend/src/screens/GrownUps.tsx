import { ArrowLeft, Check, ChevronRight, GraduationCap, House, Tablet, Users, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, type Learner } from '../api'
import { DotLoader } from '../components/DotLoader'
import { FamilyCode } from '../components/FamilyCode'
import { StageBadge } from '../components/StageBadge'
import { knownCount } from '../components/LevelStars'
import { accentOf, lastLearner, learns, setLastLearner, setSharedDevice, sharedDevice } from '../learner'
import { setSoundOn, soundOn } from '../sound'
import { bi } from '../ui'
import { UiLangSwitch } from '../components/UiLangSwitch'

// For grown-ups (/grownups, behind the grown-up question): every child's parent view and
// teacher view in one place, plus the account (Google sign-in), the family code and this
// device. Kept off the children's screens so a child never wanders into them.

export function GrownUps({ onBack }: { onBack: () => void }) {
  const [learners, setLearners] = useState<Learner[] | null>(null)
  useEffect(() => {
    api.learners().then(setLearners).catch(() => setLearners([]))
  }, [])

  return (
    <main className="mx-auto max-w-[960px] px-4 py-8 font-ui md:px-8">
      <div className="mb-6 flex items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="flex min-h-10 items-center gap-2 text-body text-ink-2 hover:text-ink">
          <ArrowLeft size={20} strokeWidth={1.75} /> {bi('पछाडि', 'Back')}
        </button>
        <UiLangSwitch />
      </div>
      <h1 className="m-0 mb-1 text-display font-semibold">{bi('ठूला मान्छेका लागि', 'For grown-ups')}</h1>
      <p className="m-0 mb-8 text-body text-ink-3">How each child is doing, what to practise at home, and your account.</p>

      {/* first: the most common reason a grown-up comes here from a child's screen */}
      {learners && learners.length > 1 && (
        <>
          <h2 className="m-0 mb-3 text-h2 font-semibold">{bi('पढ्ने बच्चा फेर्नुहोस्', 'Change reader')}</h2>
          <ul className="m-0 mb-8 flex list-none flex-wrap gap-3 p-0">
            {learners.map((l) => (
              <li key={l.id}>
                <a href={`/child/${l.id}`} onClick={() => setLastLearner(l.id)}
                  className={`flex min-h-tap items-center gap-3 rounded-md border bg-card py-2 pl-2 pr-4 hover:bg-paper-sunken ${l.id === lastLearner() ? 'border-primary' : 'border-line'}`}>
                  <span className={`size-12 shrink-0 overflow-hidden rounded-full border-4 ${accentOf(l.id).ring}`}>
                    <img src={l.avatar_url} alt="" className="size-full object-cover" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
                  </span>
                  <span className="text-h3 font-semibold">{bi(l.name.ne, l.name.en)}</span>
                  {l.id === lastLearner() && <span className="flex items-center gap-1 text-small text-primary"><Check size={16} /> {bi('अहिले', 'Now')}</span>}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className="m-0 mb-3 text-h2 font-semibold">{bi('बच्चाहरू', 'Children')}</h2>
      {!learners ? <div className="mb-8"><DotLoader /></div> : (
        <ul className="m-0 mb-8 grid list-none gap-3 p-0 md:grid-cols-2">
          {learners.map((l) => <ChildCard key={l.id} l={l} />)}
        </ul>
      )}

      <h2 className="m-0 mb-3 text-h2 font-semibold">{bi('सेटिङ', 'Settings')}</h2>
      <div className="grid gap-3 md:grid-cols-2">
        <FamilyCode />
        <div className="md:col-span-2"><DeviceSettings /></div>
      </div>
      {/* / opens the last child on this device, so the landing page lives at /welcome too */}
      <a href="/welcome" className="mt-8 flex min-h-10 items-center gap-2 text-body text-ink-2 underline underline-offset-4 hover:text-ink">
        <House size={20} strokeWidth={1.75} /> {bi('Athena को गृहपृष्ठ', 'Athena home page')}
      </a>
    </main>
  )
}

// One child: the card opens the parent view; the teacher view is a quiet link under it.
function ChildCard({ l }: { l: Learner }) {
  return (
    <li className="flex flex-col overflow-hidden rounded-md border border-line bg-card">
      <a href={`/parent/${l.id}`} className="flex min-h-11 items-center gap-3 p-4 hover:bg-paper-sunken">
        <div className={`size-12 shrink-0 overflow-hidden rounded-full border-4 ${accentOf(l.id).ring}`}>
          <img src={l.avatar_url} alt="" className="size-full object-cover" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-h3 font-semibold">
            <span className="font-story-ne">{l.name.ne}</span> <span className="text-ink-3">· {l.name.en}</span>
          </div>
          {l.profile.demo_copy && <span className="text-caption text-ink-3">{bi('नमुना', 'Sample data')}</span>}
          <div className="mt-1 flex flex-col gap-1 text-small text-ink-2">
            {(['ne', 'en'] as const).filter((x) => learns(l, x)).map((x) => (
              <span key={x} className="flex flex-wrap items-center gap-x-2">
                {x === 'ne' ? 'Nepali' : 'English'} <StageBadge stage={l.stage[x]} lang={x} className="text-caption" />
                <span className="font-mono tabular-nums">{knownCount(l, x)}</span> {x === 'ne' ? 'letters' : 'sounds'}
              </span>
            ))}
          </div>
        </div>
        <span className="flex shrink-0 items-center gap-1 text-body text-primary">
          <span className="hidden sm:inline">{bi('अभिभावकको दृश्य', 'Parent view')}</span> <ChevronRight size={20} aria-hidden />
        </span>
      </a>
      <a href={`/mastery/${l.id}`} className="flex min-h-10 items-center gap-2 border-t border-line px-4 text-small text-ink-2 hover:bg-paper-sunken hover:text-ink">
        <GraduationCap size={16} /> {bi('शिक्षकको दृश्य', 'Teacher view')}
      </a>
    </li>
  )
}

// Settings that belong to this phone or tablet, not to a child.
function DeviceSettings() {
  const [sound, setSound] = useState(soundOn())
  const [shared, setShared] = useState(sharedDevice())
  const row = 'flex min-h-11 items-center gap-3 rounded-md border px-3 text-left text-body'
  const on = 'border-primary bg-primary-soft text-primary'
  const off = 'border-line-strong text-ink-2 hover:bg-paper-sunken'
  return (
    <section className="rounded-md border border-line bg-card p-4">
      <h3 className="m-0 mb-3 flex items-center gap-2 text-h3 font-semibold"><Tablet size={20} /> {bi('यो उपकरण', 'This device')}</h3>
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <button type="button" aria-pressed={sound} className={`${row} w-full ${sound ? on : off}`}
            onClick={() => (setSoundOn(!sound), setSound(!sound))}>
            {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
            {sound ? bi('आवाज खुला', 'Sounds on') : bi('आवाज बन्द', 'Sounds off')}
          </button>
          <p className="m-0 mt-1 text-small text-ink-3">{bi('थिच्दाको आवाज; बोली सधैँ सुनिन्छ।', 'Tap sounds. Speech always plays.')}</p>
        </div>
        <div>
          <button type="button" aria-pressed={shared} className={`${row} w-full ${shared ? on : off}`}
            onClick={() => (setSharedDevice(!shared), setShared(!shared))}>
            {shared ? <Check size={18} /> : <Users size={18} />}
            {bi('साझा उपकरण: हरेक पटक को पढ्दै छ भनेर सोध्ने', "Shared device: ask who's reading each time")}
          </button>
          <p className="m-0 mt-1 text-small text-ink-3">
            {bi(
              'बन्द हुँदा, यो उपकरण अन्तिम पटक पढेको बच्चामै खुल्छ। बच्चा बदल्न उसको चित्र थिच्नुहोस्।',
              'When off, this device opens on the child who read last. To change child, tap their picture.',
            )}
          </p>
        </div>
      </div>
    </section>
  )
}
