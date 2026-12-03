import { useEffect, useState } from 'react'
import { api, type Language } from './api'
import { leaveGrownUps, ParentGate } from './components/ParentGate'
import { SwitchReadersHere } from './components/SwitchReaders'
import { AddLearner } from './screens/AddLearner'
import { DiagnosticScreen } from './screens/DiagnosticScreen'
import { LearnerPick } from './screens/LearnerPick'
import { MasteryScreen } from './screens/MasteryScreen'
import { MathsScreen } from './screens/MathsScreen'
import { ParentScreen, type ParentTab } from './screens/ParentScreen'
import { StoryReview } from './screens/StoryReview'
import { StoryScreen } from './screens/StoryScreen'
import { ChildHome } from './screens/ChildHome'
import { ClapScreen } from './screens/ClapScreen'
import { GrownUps } from './screens/GrownUps'
import { Invest } from './screens/Invest'
import { Landing, type LandingStep } from './screens/Landing'
import { Styleguide } from './screens/Styleguide'
import { TeachScreen } from './screens/TeachScreen'
import { WarmUpScreen } from './screens/WarmUpScreen'
import { DoneScreen } from './screens/DoneScreen'
import { PlayScreen } from './screens/PlayScreen'
import { back, go, interceptLinks } from './nav'
import { useTapSounds } from './hooks/useTapSounds'
import { lastLearner, sharedDevice } from './learner'
import { onUiLang, uiLang } from './ui'

type Route =
  | { name: 'pick' }
  | { name: 'switch' }
  | { name: 'warmup'; learnerId: string; lang: Language }
  | { name: 'done'; learnerId: string }
  | { name: 'play'; learnerId: string }
  | { name: 'child'; learnerId: string }
  | { name: 'grownups' }
  | { name: 'styleguide' }
  | { name: 'new' }
  | { name: 'check'; learnerId: string; lang: Language }
  | { name: 'mastery'; learnerId: string }
  | { name: 'parent'; learnerId: string; tab: ParentTab }
  | { name: 'review'; learnerId: string; storyId: string }
  | { name: 'story'; learnerId: string; lang: Language }
  | { name: 'maths'; learnerId: string; lang: Language }
  | { name: 'teach'; learnerId: string; lang: Language }
  | { name: 'clap'; learnerId: string; lang: Language }
  | { name: 'landing'; step: LandingStep }
  | { name: 'invest' }

// Routes (clean paths, nav.ts): /  /welcome  /invest  /app  /new  /check/<learner>/<ne|en>  /styleguide  /mastery/<learner>
//   /parent/<learner>[/story/<id>]  /read/<learner>/<ne|en>  /maths/<learner>/<ne|en>  /teach/<learner>/<ne|en>
function parse(path: string): Route {
  const p = path.replace(/\/+$/, '') || '/'
  if (p === '/') return { name: 'landing', step: 'hero' }
  if (p === '/welcome') return { name: 'landing', step: 'hero' } // the landing page even on a device with a child
  if (p === '/start') return { name: 'landing', step: 'account' }
  if (p === '/start/child') return { name: 'landing', step: 'learner' }
  if (p === '/invest') return { name: 'invest' } // linked only from the landing page's top bar
  if (p === '/app') return { name: 'pick' }
  if (p === '/switch') return { name: 'switch' }
  const wu = p.match(/^\/warmup\/([\w-]+)\/(ne|en)$/)
  if (wu) return { name: 'warmup', learnerId: wu[1], lang: wu[2] as Language }
  const pl = p.match(/^\/play\/([\w-]+)$/)
  if (pl) return { name: 'play', learnerId: pl[1] }
  const dn = p.match(/^\/done\/([\w-]+)$/)
  if (dn) return { name: 'done', learnerId: dn[1] }
  if (p === '/grownups') return { name: 'grownups' }
  const ch = p.match(/^\/child\/([\w-]+)$/)
  if (ch) return { name: 'child', learnerId: ch[1] }
  if (p === '/styleguide') return { name: 'styleguide' }
  if (p === '/new') return { name: 'new' }
  const ck = p.match(/^\/check\/([\w-]+)\/(ne|en)$/)
  if (ck) return { name: 'check', learnerId: ck[1], lang: ck[2] as Language }
  const mm = p.match(/^\/mastery\/([\w-]+)$/)
  if (mm) return { name: 'mastery', learnerId: mm[1] }
  const rv = p.match(/^\/parent\/([\w-]+)\/story\/([\w-]+)$/)
  if (rv) return { name: 'review', learnerId: rv[1], storyId: rv[2] }
  const pm = p.match(/^\/parent\/([\w-]+)(?:\/(today|progress|stories|settings))?$/)
  if (pm) return { name: 'parent', learnerId: pm[1], tab: (pm[2] ?? 'today') as ParentTab }
  const mt = p.match(/^\/maths\/([\w-]+)\/(ne|en)$/)
  if (mt) return { name: 'maths', learnerId: mt[1], lang: mt[2] as Language }
  const cl = p.match(/^\/clap\/([\w-]+)\/(ne|en)$/)
  if (cl) return { name: 'clap', learnerId: cl[1], lang: cl[2] as Language }
  const tc = p.match(/^\/teach\/([\w-]+)\/(ne|en)$/)
  if (tc) return { name: 'teach', learnerId: tc[1], lang: tc[2] as Language }
  const m = p.match(/^\/read\/([\w-]+)\/(ne|en)$/)
  return m ? { name: 'story', learnerId: m[1], lang: m[2] as Language } : { name: 'landing', step: 'hero' }
}

// The child surface (DESIGN.md §1): picture-book screens a child uses alone.
const CHILD_ROUTES = new Set<Route['name']>(['pick', 'child', 'new', 'check', 'story', 'maths', 'teach', 'clap', 'warmup', 'done', 'play'])

// Old links (/#/parent/x) still work: moved to the clean path once, before the first render.
if (location.hash.startsWith('#/')) history.replaceState(null, '', location.hash.slice(1))

// Opening the app on a device that already has a child: straight in, no landing page
// (UX_AUDIT §8.1). /app then opens the last child's home.
if (location.pathname === '/' && lastLearner() && !sharedDevice()) history.replaceState(null, '', '/app')

export default function App() {
  const [route, setRoute] = useState<Route>(() => parse(location.pathname))
  const [, setUi] = useState(uiLang) // a language change re-renders every screen's labels
  useEffect(() => onUiLang(setUi), [])
  useTapSounds(CHILD_ROUTES.has(route.name)) // every child tap makes a sound; adult pages stay silent
  // a child's screen closes the grown-up pages: the next way in asks the grown-up question again
  useEffect(() => {
    if (CHILD_ROUTES.has(route.name)) leaveGrownUps()
  }, [route.name])

  useEffect(() => {
    const onNav = () => {
      setRoute(parse(location.pathname))
      scrollTo(0, 0)
    }
    addEventListener('popstate', onNav)
    const stop = interceptLinks()
    return () => {
      removeEventListener('popstate', onNav)
      stop()
    }
  }, [])

  if (route.name === 'landing') return <Landing step={route.step} />
  if (route.name === 'invest') return <Invest />
  if (route.name === 'styleguide') return <Styleguide />
  if (route.name === 'new')
    return (
      <AddLearner
        onDone={(id, langs) => go(`/check/${id}/${langs === 'en' ? 'en' : 'ne'}`)}
        onBack={() => back('/app')} // where they came from (the landing steps or /app)
      />
    )
  if (route.name === 'check')
    return (
      <DiagnosticScreen
        key={`${route.learnerId}/${route.lang}`}
        learnerId={route.learnerId}
        lang={route.lang}
        // Nepali first, then English (if the child learns both), then the learner list
        onDone={() =>
          api
            .learner(route.learnerId)
            .then((l) => go(route.lang === 'ne' && (l.profile.languages ?? 'both') !== 'ne' ? `/check/${route.learnerId}/en` : `/child/${route.learnerId}`))
            .catch(() => go(`/child/${route.learnerId}`))
        }
      />
    )
  if (route.name === 'review')
    return <ParentGate onBack={() => go('/grownups')}><StoryReview learnerId={route.learnerId} storyId={route.storyId} onBack={() => go(`/parent/${route.learnerId}/stories`)} /></ParentGate>
  const grownups = () => go('/grownups')
  if (route.name === 'grownups') return <ParentGate onBack={() => go('/app')}><GrownUps onBack={() => go('/switch')} /></ParentGate>
  if (route.name === 'child') return <ChildHome key={route.learnerId} learnerId={route.learnerId} onSwitch={() => go('/switch')} />
  if (route.name === 'warmup')
    return <WarmUpScreen key={`${route.learnerId}/${route.lang}`} learnerId={route.learnerId} lang={route.lang} onBack={() => go(`/child/${route.learnerId}`)} />
  if (route.name === 'play') return <PlayScreen key={route.learnerId} learnerId={route.learnerId} onBack={() => go(`/child/${route.learnerId}`)} />
  if (route.name === 'done') return <DoneScreen key={route.learnerId} learnerId={route.learnerId} onHome={() => go(`/child/${route.learnerId}`)} />
  if (route.name === 'switch') return <ParentGate art={<SwitchReadersHere />} onBack={() => back('/app')}><LearnerPick mode="switch" /></ParentGate>
  if (route.name === 'parent')
    return <ParentGate onBack={grownups}><ParentScreen learnerId={route.learnerId} tab={route.tab} onBack={grownups} /></ParentGate>
  if (route.name === 'mastery')
    return <ParentGate onBack={grownups}><MasteryScreen learnerId={route.learnerId} onBack={grownups} /></ParentGate>
  if (route.name === 'clap')
    return <ClapScreen key={`${route.learnerId}/${route.lang}`} learnerId={route.learnerId} lang={route.lang} onBack={() => go(`/play/${route.learnerId}`)} />
  if (route.name === 'teach')
    return <TeachScreen key={`${route.learnerId}/${route.lang}`} learnerId={route.learnerId} lang={route.lang} onBack={() => go(`/play/${route.learnerId}`)} />
  if (route.name === 'maths')
    return <MathsScreen key={`${route.learnerId}/${route.lang}`} learnerId={route.learnerId} lang={route.lang} onBack={() => go(`/play/${route.learnerId}`)} />
  if (route.name === 'story') {
    return (
      <StoryScreen
        key={`${route.learnerId}/${route.lang}`}
        learnerId={route.learnerId}
        lang={route.lang}
        onBack={() => go(`/child/${route.learnerId}`)}
      />
    )
  }
  return <LearnerPick mode="open" />
}
