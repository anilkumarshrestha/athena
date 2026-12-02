import { ArrowRight, Check, Volume2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { components } from '../api-types'
import { api, type Language } from '../api'
import { PandaLoader } from '../components/RedPanda'
import { RiverCrossing } from '../components/RiverCrossing'
import { UnitChip } from '../components/UnitChip'
import { sfx, tapEchoMs } from '../sound'
import { bi } from '../ui'
import { SpeakButton } from '../components/SpeakButton'
import { hush, phraseUrl, say as speak } from '../speech'

type Diagnostic = components['schemas']['DiagnosticOut']
type Placement = components['schemas']['PlacementOut']

// Placement as a little game: the child's favourite animal crosses a river, one stone per
// round. Round 0: hear a letter, tap it (the child plays alone). Then cards the child reads
// aloud while the adult taps. Never "wrong": every answer just brings the next card.
// Shorter: a round ends after 2 misses, or early after 3 quick correct answers.
// Tier logic mirrors athena/diagnostic.py; the server re-scores every answer.

const chunky =
  'flex min-h-20 flex-1 items-center justify-center gap-3 rounded-xl border-2 border-b-4 px-6 text-child-label font-bold transition-colors duration-150 active:translate-y-1 active:border-b-2'

const QUICK_MS = 4000
const EARLY_PASS = 3
const MISSES_END = 2

// favourite animal id -> Nepali noun (its picture is cached and shared)
const GUIDE: Record<string, { ne: string; en: string }> = {
  goat: { ne: 'खसी', en: 'goat' },
  cat: { ne: 'बिरालो', en: 'cat' },
  dog: { ne: 'कुकुर', en: 'dog' },
  hen: { ne: 'कुखुरा', en: 'hen' },
  cow: { ne: 'गाई', en: 'cow' },
  buffalo: { ne: 'भैंसी', en: 'buffalo' },
  bird: { ne: 'चरा', en: 'bird' },
  yak: { ne: 'याक', en: 'yak' },
  rabbit: { ne: 'खरायो', en: 'rabbit' },
}

export function DiagnosticScreen({ learnerId, lang, onDone }: { learnerId: string; lang: Language; onDone: () => void }) {
  const [deck, setDeck] = useState<Diagnostic | null>(null)
  const [guide, setGuide] = useState(GUIDE.goat)
  const [tierIdx, setTierIdx] = useState(0)
  const [cardIdx, setCardIdx] = useState(0)
  const [answers, setAnswers] = useState<Record<string, boolean>>({})
  const [tapped, setTapped] = useState<string | null>(null)
  const [result, setResult] = useState<Placement | null>(null)
  const [error, setError] = useState<string | null>(null)
  const shownAt = useRef(performance.now())
  const run = useRef({ quick: 0, misses: 0 })
  const times = useRef<Record<string, number>>({})

  useEffect(() => {
    api.diagnostic(learnerId, lang).then(setDeck).catch((e) => setError(String(e.message ?? e)))
    api.learner(learnerId).then((l) => setGuide(GUIDE[l.profile.favorite_animal ?? ''] ?? GUIDE.goat)).catch(() => {})
  }, [learnerId, lang])

  const tier = deck?.tiers[tierIdx]
  const card = tier?.cards[cardIdx]
  const isNe = lang === 'ne'
  const story = isNe ? 'font-story-ne' : 'font-story-en'

  // Every listening card's sound is fetched as soon as the deck arrives, so each card speaks
  // the moment it appears instead of waiting for the audio to load.
  const sounds = useRef<Map<string, HTMLAudioElement>>(new Map())
  useEffect(() => {
    for (const t of deck?.tiers ?? []) {
      if (t.kind !== 'listen') continue
      for (const c of t.cards) {
        if (sounds.current.has(c.text)) continue
        const a = new Audio(api.diagnosticSoundUrl(lang, c.text))
        a.preload = 'auto'
        sounds.current.set(c.text, a)
      }
    }
  }, [deck, lang])

  const say = useCallback((text: string) => {
    const a = sounds.current.get(text) ?? new Audio(api.diagnosticSoundUrl(lang, text))
    a.currentTime = 0
    // not on top of the tap that moved to this card (it sounded like a double tap)
    setTimeout(() => a.play().catch(() => {}), tapEchoMs())
  }, [lang])

  // Listen cards speak themselves when they appear. The very first one is preceded by the
  // spoken instruction ("Listen, then tap that letter."); its timer starts after that.
  const firstListen = tierIdx === 0 && cardIdx === 0 && tier?.kind === 'listen'
  useEffect(() => {
    shownAt.current = performance.now()
    setTapped(null)
    if (tier?.kind !== 'listen' || !card) return
    if (!firstListen) return say(card.text)
    let live = true
    speak(phraseUrl(lang, 'listen_tap')).then(() => {
      if (!live) return
      shownAt.current = performance.now()
      say(card.text)
    })
    return () => {
      live = false
      hush()
    }
  }, [tier?.kind, card, say, firstListen, lang])

  const answer = (ok: boolean) => {
    if (!deck || !tier || !card) return
    const all = { ...answers, [card.id]: ok }
    setAnswers(all)
    times.current[card.id] = Math.round(performance.now() - shownAt.current) // quick sentences place higher
    const quick = ok && performance.now() - shownAt.current < QUICK_MS
    run.current = { quick: quick ? run.current.quick + 1 : 0, misses: run.current.misses + (ok ? 0 : 1) }

    const isListen = tier.kind === 'listen'
    const lastCard = cardIdx + 1 >= tier.cards.length
    // early pass only with no slip in the round: the server scores every card asked, and one miss
    // out of 4 used to fail there while the screen moved on (pilot 2026-11-23)
    const earlyPass = !isListen && run.current.misses === 0 && run.current.quick >= EARLY_PASS
    const earlyFail = !isListen && run.current.misses >= MISSES_END
    if (!lastCard && !earlyPass && !earlyFail) return setCardIdx(cardIdx + 1)

    // Round over: listening always leads on to reading; a reading round continues if it went well.
    const asked = tier.cards.filter((c) => c.id in all).map((c) => all[c.id])
    const passed = isListen || earlyPass || (!earlyFail && asked.filter(Boolean).length / asked.length >= deck.pass_rate)
    const next = deck.tiers.findIndex((t, i) => i > tierIdx && (passed || t.always) && !(t.kind === 'listen'))
    run.current = { quick: 0, misses: 0 }
    if (next === -1) {
      api
        .placement(learnerId, lang, all, times.current)
        .then((r) => {
          sfx.tada() // the animal reached the far bank
          setResult(r)
        })
        .catch((e) => setError(String(e.message ?? e)))
      setTierIdx(deck.tiers.length) // no card shown while placing
      return
    }
    sfx.plop() // hop to the next stone
    setTierIdx(next)
    setCardIdx(0)
  }

  const tapTile = (option: string) => {
    if (!card || tapped) return
    // the tap sound (useTapSounds) is the same right or wrong: never a "wrong" sound
    setTapped(option)
    // Same calm transition either way: no "wrong" sound or colour for the child.
    setTimeout(() => answer(option === card.text), 450)
  }

  const stones = deck ? deck.tiers.filter((t) => t.kind === 'read' && !t.always).length + 1 : 0
  const stone = Math.min(stones - 1, deck ? deck.tiers.slice(0, tierIdx).filter((t) => !t.always || t.kind === 'listen').length : 0)
  const pictureUrl = `/api/pictures/ne/${encodeURIComponent(guide.ne)}`

  return (
    <main className="mx-auto box-content flex max-w-story flex-col px-4 py-8 md:px-8">
      <header className="mb-4 flex items-center justify-between gap-4">
        <span className="rounded-full bg-paper-sunken px-3 py-1 text-caption text-ink-2">{isNe ? 'नेपाली' : 'English'}</span>
        {/* for the grown-up, not the child: quiet, and says who it is for */}
        <button type="button" onClick={onDone} className="min-h-10 text-small text-ink-3 underline underline-offset-4 hover:text-ink-2">
          {bi('ठूला मान्छे: छोड्नुहोस्', 'Grown-up: skip')}
        </button>
      </header>

      {!result && deck && (
        <>
          <p className={`m-0 mb-3 ${story} text-child-label font-semibold`}>
            {isNe ? `${guide.ne}लाई खोला तार्न मद्दत गर्नुस्!` : `Help the ${guide.en} cross the river!`}
          </p>
          <RiverCrossing stones={stones} current={stone} pictureUrl={pictureUrl} label={`Round ${stone + 1} of ${stones}`} />
        </>
      )}

      {error && <p className="text-body text-omitted">{error}</p>}
      {!deck && !error && <PandaLoader />}

      {deck && !result && card && tier?.kind === 'listen' && (
        <>
          <div className="mb-4 flex items-center gap-3">
            <p className={`m-0 flex-1 ${story} text-child-label text-ink-2`}>
              {isNe ? 'सुन्नुस्, अनि त्यही अक्षर छान्नुस्।' : 'Listen, then tap that letter.'}
            </p>
            <SpeakButton urls={[phraseUrl(lang, 'listen_tap')]} />
          </div>
          <div className="mb-6 flex justify-center">
            <button type="button" onClick={() => say(card.text)} aria-label="Hear it again"
              className="flex size-24 items-center justify-center rounded-full border-2 border-b-4 border-primary-hover bg-primary text-on-primary active:translate-y-1">
              <Volume2 size={44} strokeWidth={2} />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-4">
            {card.options.map((o) => (
              <button key={`${card.id}-${o}`} type="button" onClick={() => tapTile(o)} disabled={tapped !== null}
                className={`flex min-h-32 items-center justify-center rounded-2xl border-2 border-b-4 ${story} text-[64px] leading-none font-semibold transition-colors duration-150 active:translate-y-1 ${
                  tapped === o ? 'border-primary bg-primary-soft' : 'border-line bg-card hover:bg-paper-sunken'
                }`}>
                {o}
              </button>
            ))}
          </div>
        </>
      )}

      {deck && !result && card && tier?.kind !== 'listen' && (
        <>
          {/* a grown-up sits with the child for the reading rounds and taps the answer */}
          <p className="m-0 mb-4 text-body text-ink-3">
            {bi('बच्चालाई यो ठूलो स्वरमा पढ्न भन्नुहोस्।', 'Ask the child to read this aloud.')}
          </p>
          <div className="mb-8 flex min-h-72 items-center justify-center rounded-2xl border-2 border-b-4 border-line bg-card px-6 py-12">
            {/* a sentence card (the reading tier) is smaller and wraps, so it fits a phone */}
            <span key={card.id} className={`${story} ${card.text.includes(' ') ? 'text-story-lg leading-snug' : 'text-[96px] leading-none'} text-center font-semibold`}>{card.text}</span>
          </div>
          <div className="flex gap-4">
            <button type="button" onClick={() => answer(false)} className={`${chunky} border-line-strong bg-card text-ink-2 hover:bg-paper-sunken`}>
              {isNe ? 'अझै होइन' : 'Not yet'}
            </button>
            <button type="button" onClick={() => answer(true)} className={`${chunky} border-primary-hover bg-primary text-on-primary hover:bg-primary-hover`}>
              <Check size={28} strokeWidth={2.5} />
              {isNe ? 'पढ्यो' : 'Read it'}
            </button>
          </div>
        </>
      )}

      {deck && !result && !card && <PandaLoader label="Placing" />}

      {result && (
        <section className="flex flex-1 flex-col items-start gap-6">
          <RiverCrossing stones={stones} current={stones - 1} done pictureUrl={pictureUrl} label="Crossed the river" />
          <h1 className={`m-0 ${story} text-child-title font-bold`}>
            {isNe ? `${guide.ne} पारि पुग्यो! राम्रो!` : `The ${guide.en} crossed the river! Well done!`}
          </h1>
          {/* the starting point is for the grown-up: set apart, in both languages */}
          <div className="flex w-full flex-col gap-3 rounded-lg border border-line bg-card p-4 font-ui">
            <p className="m-0 text-small font-semibold text-ink-3">{bi('ठूला मान्छेका लागि', 'For grown-ups')}</p>
            <p className="m-0 text-body text-ink-2">
              {bi(
                `तह ${result.learner.stage[lang].n} बाट सुरु, ${result.mastered} ${isNe ? 'अक्षर' : 'ध्वनि'} पहिले नै आउँछ। पहिले अभ्यास गर्ने:`,
                `Starting at Level ${result.learner.stage[lang].n}, already knows ${result.mastered} ${isNe ? 'letters' : 'sounds'}. First to practise:`,
              )}
            </p>
            <div className="flex flex-wrap gap-3">
              {result.practicing.map((u) => (
                <UnitChip key={u} unit={u} state="practicing" size="lg" lang={lang} />
              ))}
            </div>
          </div>
          <button type="button" onClick={onDone} className={`${chunky} flex-none border-primary-hover bg-primary text-on-primary hover:bg-primary-hover`}>
            {isNe ? 'अगाडि' : 'Continue'}
            <ArrowRight size={28} strokeWidth={2.5} />
          </button>
        </section>
      )}
    </main>
  )
}
