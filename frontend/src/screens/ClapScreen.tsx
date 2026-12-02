import { Celebration } from '../components/Celebration'
import { ArrowLeft, Star, Volume2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { components } from '../api-types'
import { api, type Language } from '../api'
import { beatParts } from '../beatTiming'
import { ClapIcon, TapFinger } from '../components/ClapIcon'
import { PandaLoader } from '../components/RedPanda'
import { sfx, soundOn } from '../sound'
import { phraseUrl } from '../speech'
import { TodayNext } from '../components/TodayPath'
import { inToday, markDone } from '../today'

type ClapWord = components['schemas']['ClapWordOut']

// Clap the word (athena/clap.py): hear a word, tap the clap icon once for each part (सी·ता, rab·bit).
// The first word shows itself first (the parts light up with a clap each), with a spoken
// instruction, because the youngest children cannot read the instruction.
// A soft music bed plays underneath (Lyria, shipped). Code counts the taps; a miss is never
// "wrong": the beats light up one by one with a pop ("let's clap together"), then try again.

const IDLE_MS = 1400 // no tap for this long after the first: the child is done
const DEMO_MS = 650
// the demo: the narrator's word, slowed, once whole and then part by part (beatTiming.ts),
// the finger tapping on each part's vowel as it is said
const DEMO_RATE = 0.8 // slower than the recording, pitch kept
const WORD_GAP_MS = 700 // after the whole word
const PART_GAP_MS = 450 // between the parts: "sun … sets"
const FINGER_MS = 350 // keep in step with --animate-finger-tap
const FINGER_PRESS_MS = 140 // when the finger touches the button (40% of the tap)
const DEMO_STEP_MS = 650 // even taps, when the recording can't be read

export function ClapScreen({ learnerId, lang, onBack }: { learnerId: string; lang: Language; onBack: () => void }) {
  const [words, setWords] = useState<ClapWord[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [i, setI] = useState(0)
  const [taps, setTaps] = useState(0)
  const [state, setState] = useState<'listen' | 'demo' | 'tapping' | 'right' | 'together' | 'done'>('listen')
  const [lit, setLit] = useState(-1) // beat highlighted in the demo / after a right answer
  const [stars, setStars] = useState(0)
  const [cheer, setCheer] = useState(0) // the right number of claps: confetti and a cheer
  const [claps, setClaps] = useState(0) // every press, so the button's hands clap each time
  const [fingerTap, setFingerTap] = useState(0) // the demo finger's taps (restarts its animation)
  const [pressed, setPressed] = useState(false) // the clap button held down by the demo finger
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const bed = useRef<HTMLAudioElement | null>(null)
  const isNe = lang === 'ne'
  const font = isNe ? 'font-story-ne' : 'font-story-en'
  const w = words?.[i]
  const today = useMemo(() => inToday(), []) // opened from today's reading

  useEffect(() => {
    api.clapRound(learnerId, lang).then(setWords).catch((e) => setError(String(e.message ?? e)))
  }, [learnerId, lang])

  // the music bed: quiet, looping, only with sounds on
  useEffect(() => {
    if (!soundOn()) return
    const a = new Audio('/music/clap_bed.mp3')
    a.loop = true
    a.volume = 0.22
    bed.current = a
    a.play().catch(() => {})
    return () => a.pause()
  }, [])

  const say = useCallback(() => {
    if (!w) return
    new Audio(api.clapAudioUrl(learnerId, lang, w.word)).play().catch(() => {})
  }, [w, learnerId, lang])

  useEffect(() => {
    if (!w) return
    setTaps(0)
    setLit(-1)
    setState('listen')
    if (i === 0) {
      // show, then ask: "Tap the clap icon once for each part of the word. Watch!" -> the word,
      // then the word part by part while a finger taps the button on each (सी … ता) -> "Now you!"
      setState('demo')
      setFingerTap(0)
      const n = w.beats.length
      const intro = new Audio(phraseUrl(lang, 'clap_intro'))
      // fetched and split while the intro plays (beatTiming.ts)
      const timing = beatParts(api.clapAudioUrl(learnerId, lang, w.word), n)
      let word: HTMLAudioElement | null = null
      let cancelled = false
      const timers: ReturnType<typeof setTimeout>[] = []
      const at = (ms: number, f: () => void) => timers.push(setTimeout(() => !cancelled && f(), ms))
      const fingerDown = (k: number) => setFingerTap(k + 1) // the finger starts its tap
      const pressDown = (k: number) => {
        setPressed(true)
        setClaps((c) => c + 1)
        setTaps(k + 1)
        setLit(k)
        sfx.pop()
        at(150, () => setPressed(false))
      }
      const yourTurn = () => {
        setTaps(0)
        setLit(-1)
        new Audio(phraseUrl(lang, 'your_turn')).play().catch(() => {})
        setState('tapping')
      }
      const wait = (ms: number) => new Promise<void>((r) => at(ms, r))
      // play [from, to) seconds of the recording; each mark fires when the audio itself reaches
      // its time (read every frame), so the taps follow the voice, not a timer
      const clip = (from: number, to: number, marks: [number, () => void][] = []) =>
        new Promise<void>((resolve) => {
          const a = word!
          const left = [...marks].sort((x, y) => x[0] - y[0])
          let done = false
          const finish = () => {
            if (done) return
            done = true
            a.pause()
            left.splice(0).forEach(([, f]) => !cancelled && f())
            resolve()
          }
          const tick = () => {
            if (cancelled || done) return
            while (left.length && a.currentTime >= left[0][0]) left.shift()![1]()
            if (a.currentTime >= to || a.ended) finish()
            else requestAnimationFrame(tick)
          }
          a.currentTime = from
          a.play().then(() => requestAnimationFrame(tick), finish)
          at(((to - from) * 1000) / DEMO_RATE + 1500, finish) // stalled audio: carry on
        })
      const demo = async () => {
        if (cancelled) return
        const t = await timing
        if (cancelled) return
        if (!t || t.bounds.length !== n + 1) {
          // no recording: even taps, so the finger still shows the idea
          say()
          w.beats.forEach((_, k) => {
            at(900 + k * DEMO_STEP_MS - FINGER_PRESS_MS, () => fingerDown(k))
            at(900 + k * DEMO_STEP_MS, () => pressDown(k))
          })
          at(900 + (n - 1) * DEMO_STEP_MS + FINGER_MS + 900, yourTurn)
          return
        }
        word = new Audio(t.blobUrl)
        word.playbackRate = DEMO_RATE // pitch is kept (preservesPitch is on by default)
        // the whole word once, then part by part with a pause between, a tap on each vowel:
        // "sunsets … sun · sets". The finger starts FINGER_PRESS_MS (in audio time) before.
        const lead = (FINGER_PRESS_MS / 1000) * DEMO_RATE
        await clip(t.bounds[0], t.bounds[n])
        await wait(WORD_GAP_MS)
        for (let k = 0; k < n && !cancelled; k++) {
          await clip(t.bounds[k], t.bounds[k + 1], [[t.peaks[k] - lead, () => fingerDown(k)], [t.peaks[k], () => pressDown(k)]])
          await wait(PART_GAP_MS)
        }
        await wait(500 - PART_GAP_MS + FINGER_MS)
        if (!cancelled) yourTurn()
      }
      intro.onended = () => void demo()
      intro.play().catch(() => void demo())
      return () => {
        cancelled = true
        timers.forEach(clearTimeout)
        intro.pause()
        word?.pause()
        void timing.then((t) => t && URL.revokeObjectURL(t.blobUrl))
        setPressed(false)
      }
    }
    const t = setTimeout(() => {
      say()
      setState('tapping')
    }, 300)
    return () => clearTimeout(t)
  }, [w, say, i, lang, learnerId])

  const lightBeats = (onEnd: () => void) => {
    if (!w) return
    w.beats.forEach((_, k) => setTimeout(() => (setLit(k), sfx.pop()), (k + 1) * DEMO_MS))
    setTimeout(onEnd, (w.beats.length + 1) * DEMO_MS + 300)
  }

  const check = (n: number) => {
    if (!w) return
    api.clapAnswer(learnerId, lang, w.word, n).catch(() => {})
    if (n === w.beats.length) {
      setState('right')
      setStars((s) => s + 1)
      sfx.chime()
      setCheer((c) => c + 1)
      lightBeats(() => (i + 1 < (words?.length ?? 0) ? setI(i + 1) : finish()))
    } else {
      setState('together') // gentle: show the beats, then the child tries again
      lightBeats(() => {
        setTaps(0)
        setLit(-1)
        setState('tapping')
      })
    }
  }

  const finish = () => {
    if (today) markDone(learnerId, 'game') // today's game: done
    setState('done')
    bed.current?.pause()
    sfx.sparkle()
  }

  const tap = () => {
    if (state !== 'tapping' || !w) return
    setClaps((c) => c + 1)
    const n = taps + 1
    setTaps(n) // the tap sound is the clap sound (useTapSounds)
    clearTimeout(idle.current)
    idle.current = setTimeout(() => check(n), IDLE_MS)
  }

  return (
    // full page (like the child home): the game card fills the screen under the back arrow
    <main className="flex min-h-dvh flex-col bg-paper px-4 pb-4 pt-4 md:px-8 md:pb-8">
      {cheer > 0 && <Celebration key={cheer} />}
      <button type="button" onClick={onBack} aria-label="Back" className="mb-4 flex size-tap-core shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-paper-sunken">
        <ArrowLeft size={32} strokeWidth={1.75} />
      </button>
      {error && <p className="text-omitted">{error}</p>}
      {!words && !error && <div className="flex justify-center p-12"><PandaLoader /></div>}
      {words && words.length === 0 && (
        <p className={`rounded-2xl border-2 border-line bg-card p-8 ${font} text-child-label`}>
          {isNe ? 'अहिले ताली बजाउने शब्द छैनन्। पहिले केही अक्षर सिकौँ!' : 'No clapping words yet. Learn a few more letters first!'}
        </p>
      )}

      {state === 'done' ? (
        <section className="flex flex-1 flex-col items-center justify-center gap-4 rounded-2xl border-2 border-b-4 border-line bg-card p-10 text-center">
          <ClapIcon size={56} className="text-primary" />
          <p className={`m-0 ${font} text-child-title font-bold`}>{isNe ? 'धेरै राम्रो ताली!' : 'Great clapping!'}</p>
          <span className="flex items-center gap-1 text-sun" aria-label={`${stars} stars`}>
            {Array.from({ length: stars }, (_, k) => <Star key={k} size={32} fill="currentColor" strokeWidth={1.75} />)}
          </span>
          {today ? (
            <TodayNext learnerId={learnerId} lang={lang} />
          ) : (
            <button type="button" onClick={onBack} className="min-h-tap-core rounded-xl border-b-4 border-primary-hover bg-primary px-8 text-child-label font-bold text-on-primary">
              {isNe ? 'सकियो' : 'Done'}
            </button>
          )}
        </section>
      ) : w ? (
        <article className="flex flex-1 flex-col items-center justify-center gap-6 rounded-2xl border-2 border-b-4 border-line bg-card p-6 text-center md:gap-10">
          <p className="m-0 font-mono text-caption text-ink-3 tabular-nums">{i + 1} / {words?.length}</p>
          {w.picture_url && <img src={w.picture_url} alt="" className="size-32 rounded-2xl object-cover md:size-48" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />}
          <div className={`flex items-center gap-3 ${font} text-story-lg font-bold md:text-story-xl`}>
            {state === 'right' || state === 'together' || state === 'demo' ? (
              w.beats.map((b, k) => (
                <span key={k} className={`rounded-xl px-3 py-1 transition-colors duration-150 ${k <= lit ? 'bg-sun text-on-sun' : 'bg-paper-sunken text-ink-2'}`}>{b}</span>
              ))
            ) : (
              <span>{w.word}</span>
            )}
            <button type="button" onClick={say} aria-label="Hear it" className="flex size-tap items-center justify-center rounded-full border-2 border-sky-edge bg-sky-soft text-ink">
              <Volume2 size={22} />
            </button>
          </div>

          {/* one clap mark per tap (shape, not colour alone) */}
          <div className="flex min-h-8 items-center gap-2" aria-live="polite" aria-label={`${taps} taps`}>
            {Array.from({ length: taps }, (_, k) => (
              <span key={k} aria-hidden="true" className="animate-chip-pulse text-child-title leading-none">👏</span>
            ))}
          </div>

          <div className="relative">
            <button type="button" onPointerDown={tap} disabled={state !== 'tapping'} aria-label={isNe ? 'ताली' : 'Clap'}
              className={`flex size-44 items-center justify-center rounded-full md:size-56 border-4 border-coral-edge bg-coral text-on-primary transition-transform duration-75 active:translate-y-1 active:border-b-4 ${pressed ? 'translate-y-1 border-b-4' : 'border-b-8'} ${state === 'demo' ? '' : 'disabled:opacity-60'}`}>
              <ClapIcon size={88} clap={claps} className="md:size-28" />
            </button>
            {/* the demo finger: shows the tap the child is about to make */}
            {state === 'demo' && (
              <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-full -ml-7 -mt-16">
                <span key={fingerTap} className={`block ${fingerTap ? 'animate-finger-tap' : 'translate-y-7'}`}>
                  <TapFinger size={56} />
                </span>
              </span>
            )}
          </div>

          <p className={`m-0 min-h-8 ${font} text-child-label font-semibold text-ink-2`}>
            {state === 'demo' ? (isNe ? 'हेर्नुस्: हरेक टुक्रामा एक पटक थिचेको।' : 'Watch: one tap for each part.')
              : state === 'together' ? (isNe ? 'सँगै ताली बजाऔँ!' : "Let's clap together!")
              : state === 'right' ? (isNe ? 'ठ्याक्कै!' : 'Just right!')
              : isNe ? 'शब्दको हरेक टुक्रामा तालीको चित्र एक पटक थिच्नुस्।' : 'Tap the clap icon once for each part of the word.'}
          </p>
        </article>
      ) : null}
    </main>
  )
}
