import { ArrowRight, BookOpenCheck, HeartHandshake, Mic, ShieldCheck, Sparkles, UserRound } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { components } from '../api-types'
import { api } from '../api'
import { DotLoader } from '../components/DotLoader'
import { GoogleButton } from '../components/GoogleButton'
import { go } from '../nav'
import { grownUpHere } from '../components/ParentGate'
import { sharedDevice } from '../learner'
import { setUiLang } from '../ui'

type Family = components['schemas']['FamilyOut']
type UiLang = 'en' | 'ne'

// Landing page for grown-ups, in English or Nepali (switch top right, remembered here):
// what Athena is, then Start:
//   1. sign in with Google, or continue without an account (a private family on this browser)
//   2. add your child (onboarding), or skip and try the demo children
// A returning signed-in family goes straight to its children.
// On a device that already has a child, / opens that child (App.tsx); /welcome always shows
// this page (linked from For grown-ups).

// Leaving the landing page for the children: a grown-up is the one here, so they get the
// change-reader screen (/switch) without its gate. A shared classroom device keeps the
// child-facing "Who's reading?" picker (/app).
function toChildren(e?: { preventDefault: () => void }) {
  e?.preventDefault()
  if (sharedDevice()) return go('/app')
  grownUpHere()
  go('/switch')
}

const pic = (noun: string) => `/api/pictures/ne/${noun}`
const KEY = 'athena.uiLang'

const T = {
  en: {
    title: 'A reading friend that writes stories for your child.',
    lead: 'For children aged 4 to 10 learning to read, starting with Nepali and English. Each story uses only the letters your child can read today, about the things they love, and grows with them, letter by letter.',
    start: 'Start',
    features: [
      ['Stories written for one child', 'About their favourite animal, food and games, and their best friends can join in. Every word uses only letters they can read, checked by code, not by the AI.'],
      ['Listens as they read aloud', 'Follows each word, notices where they get stuck, and helps in the way that works for them. Never says "wrong".'],
      ['Letters, stories and maths', 'A playful letter game finds the starting point; new letters come when they unlock the most words. Maths grows from counting to times tables.'],
      ['Clear for parents', 'What they learned this week, how their reading speed grows, what is hard, why each story was chosen, ideas for home, time limits.'],
    ],
    safety: 'Every story is checked for child safety. First name only, no recordings kept.',
    tourTitle: 'Try it in 3 minutes',
    tour: [
      'Press Start, then "Continue without an account", then "Skip, try demo". You get your own private copies of three demo children.',
      'Tap Leo, then English. Press the microphone and read the story aloud: words light up as you read. Tap any word for help.',
      'To switch to Sita, tap Leo\'s picture (top left): changing reader is for grown-ups, so type the number words as digits. Then tap Sita, then नेपाली. Every word uses only letters Sita knows. Press "Show in English" under the story to read it.',
      'From Play, try teaching the child\'s reading buddy ("Teach the dog"): it reads with mistakes and you catch them.',
      'Open "For grown-ups" (type the number words as digits), then a Parent view: the week, why each story was written, what is hard.',
    ],
    already: 'Already here? Go to your children',
    accountTitle: 'Your account',
    accountText: "Sign in with Google to keep your children's progress and open it on any device. Or continue without an account: everything stays private to this browser, and you can sign in later from the parent view.",
    noGoogle: 'Google sign-in is not set up on this server.',
    continue: 'Continue without an account',
    keep: 'We keep only your Google account id and email. Children: first name only, no audio kept.',
    childTitle: 'Your child',
    signedAs: 'Signed in as',
    childText: 'Add your child: about a minute together, then a short letter game finds where to start. Or skip and try Athena with three demo children first.',
    add: 'Add learner (child)',
    skip: 'Skip, try demo',
  },
  ne: {
    title: 'तपाईंको बच्चाका लागि कथा लेख्ने पढाइ-साथी।',
    lead: '४ देखि १० वर्षका, पढ्न सिक्दै गरेका बालबालिकाका लागि, सुरुमा नेपाली र अङ्ग्रेजी। हरेक कथामा बच्चाले आज पढ्न सक्ने अक्षर मात्र हुन्छन्, उसलाई मन पर्ने कुराबारे, र अक्षर-अक्षर गर्दै उसैसँग बढ्छ।',
    start: 'सुरु गरौँ',
    features: [
      ['एउटै बच्चाका लागि लेखिएका कथा', 'मन पर्ने जनावर, खाना र खेलबारे, मिल्ने साथीहरू पनि कथामा आउँछन्। हरेक शब्दमा बच्चाले पढ्न सक्ने अक्षर मात्र, AI ले होइन, कोडले जाँचेको।'],
      ['ठूलो स्वरले पढ्दा सुन्छ', 'हरेक शब्द पछ्याउँछ, कहाँ अड्कियो थाहा पाउँछ, र बच्चालाई मिल्ने तरिकाले मद्दत गर्छ। कहिल्यै "गलत" भन्दैन।'],
      ['अक्षर, कथा र गणित', 'रमाइलो अक्षर-खेलले सुरु गर्ने ठाउँ पत्ता लगाउँछ; धेरै शब्द खोल्ने नयाँ अक्षर पछि आउँछन्। गणित गन्तीदेखि गुणन तालिकासम्म बढ्छ।'],
      ['अभिभावकका लागि स्पष्ट', 'यो हप्ता के सिक्यो, पढ्ने गति कसरी बढ्दैछ, के गाह्रो छ, हरेक कथा किन छानियो, घरमा गर्ने अभ्यास, समय सीमा।'],
    ],
    safety: 'हरेक कथा बाल-सुरक्षाका लागि जाँचिन्छ। पहिलो नाम मात्र, कुनै रेकर्डिङ राखिँदैन।',
    tourTitle: '३ मिनेटमा चलाएर हेर्नुहोस्',
    tour: [
      'सुरु गरौँ थिच्नुहोस्, "खाता बिना अगाडि बढ्नुहोस्", अनि "पछि, नमुना हेर्नुहोस्"। तपाईंले तीन नमुना बच्चाका आफ्नै प्रति पाउनुहुन्छ।',
      'सीता, अनि नेपाली थिच्नुहोस्। माइक थिचेर कथा ठूलो स्वरले पढ्नुहोस्: पढ्दै जाँदा शब्द बल्छन्। कुनै शब्द थिचे मद्दत आउँछ।',
      'लियोमा जान सीताको तस्बिर (माथि बायाँ) थिच्नुहोस्: पढ्ने बच्चा फेर्ने काम ठूला मान्छेको हो, त्यसैले अङ्कका शब्द अङ्कमा लेख्नुहोस्। अनि लियो र English थिच्नुहोस्: अङ्ग्रेजी पढाइ उस्तै तरिकाले।',
      '"खेल" मा बच्चाको पढ्ने साथीलाई सिकाउने खेल (जस्तै "कुकुरलाई सिकाऊ") थिच्नुहोस्: साथीले गल्ती गर्दै पढ्छ, तपाईं समात्नुहोस्।',
      '"For grown-ups" खोल्नुहोस् (अङ्ग्रेजी अङ्कका शब्द अङ्कमा लेख्नुहोस्), अनि अभिभावक पृष्ठ: यो हप्ता, हरेक कथा किन, के गाह्रो छ।',
    ],
    already: 'पहिले नै सुरु गर्नुभएको? बच्चाहरूतिर जानुहोस्',
    accountTitle: 'तपाईंको खाता',
    accountText: 'बच्चाको प्रगति राख्न र जुनसुकै उपकरणमा खोल्न Google बाट साइन इन गर्नुहोस्। वा खाता बिना अगाडि बढ्नुहोस्: सबै कुरा यही ब्राउजरमा गोप्य रहन्छ, र पछि अभिभावक पृष्ठबाट साइन इन गर्न सकिन्छ।',
    noGoogle: 'यो सर्भरमा Google साइन इन मिलाइएको छैन।',
    continue: 'खाता बिना अगाडि बढ्नुहोस्',
    keep: 'हामी तपाईंको Google खाता नम्बर र इमेल मात्र राख्छौँ। बच्चाको पहिलो नाम मात्र, कुनै आवाज राखिँदैन।',
    childTitle: 'तपाईंको बच्चा',
    signedAs: 'साइन इन:',
    childText: 'बच्चा थप्नुहोस्: सँगै करिब एक मिनेट, त्यसपछि छोटो अक्षर-खेलले सुरु गर्ने ठाउँ पत्ता लगाउँछ। वा पहिले तीन नमुना बच्चासँग Athena चलाएर हेर्नुहोस्।',
    add: 'बच्चा थप्नुहोस्',
    skip: 'पछि, नमुना हेर्नुहोस्',
  },
} as const

const ICONS = [Sparkles, Mic, BookOpenCheck, HeartHandshake]

function initialLang(): UiLang {
  try {
    return localStorage.getItem(KEY) === 'ne' ? 'ne' : 'en'
  } catch {
    return 'en'
  }
}

export type LandingStep = 'hero' | 'account' | 'learner'
const STEP_PATH: Record<LandingStep, string> = { hero: '/', account: '/start', learner: '/start/child' }

export function Landing({ step }: { step: LandingStep }) {
  const [lang, setLang] = useState<UiLang>(initialLang)
  const setStep = (s: LandingStep) => go(STEP_PATH[s]) // steps are pages: Back works through them
  const [family, setFamily] = useState<Family | null>(null)
  const [busy, setBusy] = useState(false)
  const t = T[lang]
  const font = lang === 'ne' ? 'font-story-ne' : 'font-ui'

  const choose = (l: UiLang) => {
    setLang(l)
    setUiLang(l) // the whole app's labels follow (athena/ui.ts)
  }

  const start = async () => {
    setBusy(true)
    try {
      const f = await api.family()
      setFamily(f)
      if (f.email) toChildren() // returning family: straight to the children
      else setStep('account')
    } catch {
      setStep('account')
    } finally {
      setBusy(false)
    }
  }
  // Opened straight on /start or /start/child (or via Back): load the family for these steps.
  useEffect(() => {
    if (step !== 'hero' && !family) api.family().then(setFamily).catch(() => {})
  }, [step, family])

  const signedIn = useCallback(() => {
    api.family().then(setFamily).catch(() => {})
    setStep('learner')
  }, [])

  const card = 'rounded-2xl border-2 border-b-4 border-line bg-card p-6'
  const primary =
    'flex min-h-16 w-full items-center justify-center gap-2 rounded-xl border-b-4 border-primary-hover bg-primary px-6 text-child-label font-bold text-on-primary active:translate-y-1'
  const secondary =
    'flex min-h-16 w-full items-center justify-center gap-2 rounded-xl border-2 border-b-4 border-line-strong bg-card px-6 text-child-label font-semibold text-ink active:translate-y-1'

  const header = (
    <header className="mb-10 flex items-center gap-3">
      <svg viewBox="0 0 32 32" className="size-10" aria-hidden>
        <path d="M8 25 16 6l8 19M11.5 18h9" fill="none" className="stroke-crimson" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="text-child-title font-semibold">Athena</span>
      {/* pill inside a pill: both fully rounded, so the curves nest at any padding */}
      <div role="group" aria-label="Language" className="ml-auto flex rounded-full border border-line-strong bg-card p-1">
        {(['en', 'ne'] as const).map((l) => (
          <button key={l} type="button" aria-pressed={lang === l} onClick={() => choose(l)}
            className={`min-h-10 rounded-full px-4 text-body ${l === 'ne' ? 'font-story-ne' : ''} ${lang === l ? 'bg-primary-soft font-semibold text-primary' : 'text-ink-2 hover:bg-paper-sunken'}`}>
            {l === 'en' ? 'English' : 'नेपाली'}
          </button>
        ))}
      </div>
    </header>
  )

  if (step === 'account')
    return (
      <main className={`mx-auto box-content max-w-story px-4 py-8 ${font} md:px-8`}>
        {header}
        <section className={`${card} flex flex-col items-center gap-5 text-center`}>
          <UserRound size={40} className="text-primary" />
          <h1 className="m-0 text-child-title font-bold">{t.accountTitle}</h1>
          <p className="m-0 max-w-prose text-body text-ink-2">{t.accountText}</p>
          {family?.google_client_id ? (
            <GoogleButton clientId={family.google_client_id} onSignedIn={signedIn} />
          ) : (
            <p className="m-0 text-body text-ink-3">{t.noGoogle}</p>
          )}
          <button type="button" onClick={() => setStep('learner')} className={secondary}>
            {t.continue} <ArrowRight size={24} />
          </button>
          <p className="m-0 flex items-center gap-2 text-body text-ink-3">
            <ShieldCheck size={20} className="shrink-0" /> {t.keep}
          </p>
        </section>
      </main>
    )

  if (step === 'learner')
    return (
      <main className={`mx-auto box-content max-w-story px-4 py-8 ${font} md:px-8`}>
        {header}
        <section className={`${card} flex flex-col items-center gap-5 text-center`}>
          <img src={pic('किताब')} alt="" className="size-24 rounded-2xl object-cover" />
          <h1 className="m-0 text-child-title font-bold">{t.childTitle}</h1>
          {family?.email && (
            <p className="m-0 text-body text-ink-2">
              {t.signedAs} <span className="font-ui font-semibold">{family.email}</span>
            </p>
          )}
          <p className="m-0 max-w-prose text-body text-ink-2">{t.childText}</p>
          <a href="/new" className={primary}>
            {t.add} <ArrowRight size={24} />
          </a>
          <a href="/switch" onClick={toChildren} className={secondary}>{t.skip}</a>
        </section>
      </main>
    )

  return (
    <main className={`mx-auto box-content max-w-[1100px] px-4 pb-16 pt-8 ${font} md:px-8`}>
      {header}

      <section className="mb-12 grid items-center gap-8 md:grid-cols-2">
        <div>
          <h1 className="m-0 mb-4 text-display font-bold">{t.title}</h1>
          <p className="m-0 mb-6 text-lead text-ink-2">{t.lead}</p>
          <button type="button" onClick={start} disabled={busy} className={`${primary} md:w-auto`}>
            {busy ? <DotLoader /> : <>{t.start} <ArrowRight size={26} /></>}
          </button>
        </div>
        <div className="grid grid-cols-3 gap-3" aria-hidden>
          {['बिरालो', 'चङ्गा', 'मोमो', 'हिमाल', 'किताब', 'खरायो'].map((n) => (
            <img key={n} src={pic(n)} alt="" className="aspect-square w-full rounded-2xl border-2 border-line bg-sky-soft object-cover"
              onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
          ))}
        </div>
      </section>

      <section className="mb-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {t.features.map(([title, text], i) => {
          const Icon = ICONS[i]
          return (
            <article key={title} className={card}>
              <Icon size={32} className="mb-3 text-primary" />
              <h2 className="m-0 mb-2 text-h3 font-bold">{title}</h2>
              <p className="m-0 text-body text-ink-2">{text}</p>
            </article>
          )
        })}
      </section>

      {/* a short guided path for first-time visitors (and judges) */}
      <section className={`${card} mb-12`}>
        <h2 className="m-0 mb-3 text-h2 font-bold">{t.tourTitle}</h2>
        <ol className="m-0 grid list-decimal gap-3 pl-6 text-body text-ink-2 marker:font-bold marker:text-primary">
          {t.tour.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-body text-ink-3">
        <span className="flex items-center gap-2">
          <ShieldCheck size={20} className="shrink-0" /> {t.safety}
        </span>
        <a href="/switch" onClick={toChildren} className="underline underline-offset-4">{t.already}</a>
      </footer>
    </main>
  )
}
