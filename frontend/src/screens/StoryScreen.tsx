import { ArrowLeft, ArrowRight, Square, Volume2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { components } from '../api-types'
import { LevelUpCard, StageBadge } from '../components/StageBadge'
import { api, type CloseResult, type Language, type ReadResult, type Story } from '../api'
import { ReadingLog } from '../components/ReadingLog'
import { LetterPractice } from '../components/LetterPractice'
import { EnglishGloss } from '../components/EnglishGloss'
import { ReteachPanel } from '../components/ReteachPanel'
import { StoryChoice } from '../components/StoryChoice'
import { StoryWait } from '../components/StoryWait'
import { TimeUp } from '../components/TimeUp'
import { RecordButton, StoryCard } from '../components/StoryCard'
import { VerifierLog } from '../components/VerifierLog'
import { UnitChip } from '../components/UnitChip'
import type { Outcome } from '../components/WordToken'
import { useLiveFollow } from '../hooks/useLiveFollow'
import { useNarration } from '../hooks/useNarration'
import { useRecorder } from '../hooks/useRecorder'
import { jingle, sfx, soundOn } from '../sound'
import { showsLevelNumbers } from '../learner'
import { hush, levelUpUrl, phraseUrl, say } from '../speech'
import { inToday, markDone, read as readToday, routeOf } from '../today'
import { TodayNext } from '../components/TodayPath'
import { QuestionCard, type Question } from '../components/QuestionCard'
import { go } from '../nav'

const POLL_MS = 1500

const WAIT_MS = 400 // a story slower than this shows StoryWait
const PAUSE_MS = 4000 // athena/reteach.py PAUSE_S
const AUTO_RETEACH_MS = 2800 // after the chime and the spoken praise
// The mic stops by itself when the child stops reading: soon after the last word, or after a
// long quiet anywhere (longer than PAUSE_MS, so a child stuck on a word is not cut off).
const END_QUIET_MS = 1200
const STOP_QUIET_MS = 6000

const PRAISE = {
  ne: { great: 'धेरै राम्रो पढ्यौ!', good: 'राम्रो पढ्यौ! अझ अभ्यास गरौँ।', try: 'राम्रो प्रयास! सँगै फेरि पढौँ।' },
  en: { great: 'Great reading!', good: "Good reading! Let's practise a little more.", try: "Good try! Let's read it together again." },
} as const

export function StoryScreen({ learnerId, lang, onBack }: { learnerId: string; lang: Language; onBack: () => void }) {
  const [story, setStory] = useState<Story | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showLog, setShowLog] = useState(false)
  const [reading, setReading] = useState<ReadResult | null>(null)
  const [closed, setClosed] = useState<CloseResult | null>(null)
  const [helpWord, setHelpWord] = useState<number | null>(null)
  const [helpTrigger, setHelpTrigger] = useState<'tap' | 'repeat' | 'pause'>('tap')
  const paused = useRef<Set<number>>(new Set()) // words the live guide stayed on for PAUSE_MS
  const celebration = useRef<HTMLAudioElement | null>(null)
  const jingleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const autoShown = useRef(false) // the help card opens by itself at most once per story
  const autoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [praise, setPraise] = useState<'great' | 'good' | 'try' | null>(null)
  const [fixed, setFixed] = useState<Set<number>>(new Set()) // words got right on a retry
  const [checking, setChecking] = useState(false)
  // UX-G: after the first reading, did they understand? null = not asked yet / none
  const [questions, setQuestions] = useState<Question[] | null>(null)
  const [asked, setAsked] = useState(false) // all questions answered (or none): the path goes on
  const recorder = useRecorder()
  const live = useLiveFollow(story?.id || undefined)
  const narration = useNarration(story?.id || undefined)

  // "Read to me" with music: a soft Lyria bed under the narration, only while it plays
  // (narration stops when the microphone opens, so the music does too).
  useEffect(() => {
    if (!narration.playing || !soundOn()) return
    const bed = new Audio('/music/readalong.mp3')
    bed.loop = true
    bed.volume = 0.15
    bed.play().catch(() => {})
    return () => bed.pause()
  }, [narration.playing])
  // "Read to me", then the child's turn: the buddy says "now you, press the mic" and the mic
  // pulses until it is tapped (only when the story was read to the end, not stopped).
  const [turn, setTurn] = useState(false)
  const readToMe = async () => {
    setTurn(false)
    if (await narration.play()) {
      setTurn(true)
      say(phraseUrl(lang, 'read_turn'))
    }
  }
  const readToMeRef = useRef(readToMe)
  readToMeRef.current = readToMe

  // A story opens by being read aloud: "The story is about: <title>", then the story, with no
  // tap on "Read to me" (once per story; the mic or "Stop" ends it as before).
  const autoRead = useRef<string | null>(null)
  useEffect(() => {
    if (!story || story.outcome === 'letters' || autoRead.current === story.id) return
    autoRead.current = story.id
    setTurn(false)
    hush() // the buddy's "which story?" line stops: one voice at a time
    readToMeRef.current()
  }, [story])
  const reqId = useRef(0)

  const [choices, setChoices] = useState<components['schemas']['ChoiceOut'][] | null>(null)
  // While a story is written live: the picked tile + a letter warm-up (StoryWait), shown only
  // if the story takes longer than WAIT_MS, so a prepared story never flashes it.
  const [picked, setPicked] = useState<components['schemas']['ChoiceOut'] | null>(null)
  const [waiting, setWaiting] = useState(false)
  const waitTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [units, setUnits] = useState<components['schemas']['UnitOut'][]>([])
  const [numbers, setNumbers] = useState(true) // level numbers only for ages 9+
  useEffect(() => {
    api.learner(learnerId).then((l) => (setUnits(l.units[lang] ?? []), setNumbers(showsLevelNumbers(l)))).catch(() => {})
  }, [learnerId, lang])

  const load = useCallback((theme?: string) => {
    const id = ++reqId.current
    setChoices(null)
    setStory(null)
    setReading(null)
    setClosed(null)
    setHelpWord(null)
    setPraise(null)
    setFixed(new Set())
    setError(null)
    setQuestions(null)
    setAsked(false)
    autoShown.current = false
    clearTimeout(autoTimer.current)
    clearTimeout(waitTimer.current)
    setWaiting(false)
    waitTimer.current = setTimeout(() => id === reqId.current && setWaiting(true), WAIT_MS)
    const done = () => {
      clearTimeout(waitTimer.current)
      setWaiting(false)
    }
    api
      .startSession(learnerId, lang, theme)
      .then((s) => id === reqId.current && (done(), setStory(s)))
      .catch((e) => id === reqId.current && (done(), setError(String(e.message ?? e))))
  }, [learnerId, lang])

  // Before each story: let the child pick from 3 readable stories (letter mode: none, go straight on).
  const choose = useCallback(() => {
    const id = ++reqId.current
    setPicked(null)
    setStory(null)
    setReading(null)
    setClosed(null)
    setHelpWord(null)
    setPraise(null)
    setError(null)
    clearTimeout(autoTimer.current)
    api
      .warm(learnerId) // the prepared story (a shelf story for demo children) becomes the "ready" tile
      .catch(() => ({}))
      .then(() => api.choices(learnerId, lang))
      .then((c) => id === reqId.current && (c.length ? setChoices(c) : load()))
      .catch(() => id === reqId.current && load())
  }, [learnerId, lang, load])

  useEffect(choose, [choose])

  // Image is generated in parallel; poll until it lands.
  useEffect(() => {
    if (!story || story.image_status !== 'pending') return
    const t = setTimeout(() => {
      api.story(story.id).then((s) => s.id === story.id && setStory(s)).catch(() => {})
    }, POLL_MS)
    return () => clearTimeout(t)
  }, [story])

  const outcomes = useMemo(
    () =>
      reading
        ? new Map(
            reading.words.map((w) => [w.index, (fixed.has(w.index) ? 'self_corrected' : w.outcome) as Outcome]),
          )
        : checking && live.heard.size
          ? // Instant, provisional: the words the live guide heard, while the accurate scoring
            // runs (~2 s). Replaced by that result; only it changes mastery and levels.
            new Map([...live.heard].map((i) => [i, 'correct' as Outcome]))
          : undefined,
    [reading, fixed, checking, live.heard],
  )

  // A long stop on one word while reading aloud: noted, never interrupted (the mic is open).
  useEffect(() => {
    if (recorder.state !== 'recording' || live.next == null) return
    const i = live.next
    const t = setTimeout(() => paused.current.add(i), PAUSE_MS)
    return () => clearTimeout(t)
  }, [live.next, recorder.state])

  // Opened from today's reading: the first reading of this story finishes that step, and "Next"
  // goes on along the path instead of to another story (UX_AUDIT §8.2).
  const today = useMemo(() => inToday(), [])
  const finish = (c: CloseResult, words: number) => {
    setClosed(c)
    if (story && story.outcome !== 'letters' && story.outcome !== 'wordlist') {
      const id = story.id
      api
        .questions(id)
        .then((qs) => (qs.length ? setQuestions(qs) : setAsked(true)))
        .catch(() => setAsked(true))
    } else setAsked(true)
    if (today) markDone(learnerId, 'story', { learned: c.changes.filter((x) => x.after === 'mastered').map((x) => x.unit), words })
  }
  const next = () => {
    const t = today && closed ? readToday(learnerId) : null
    if (t) go(routeOf(learnerId, t))
    else choose()
  }

  const stopping = useRef(false) // the auto-stop and a tap can both ask: stop once
  const onRecord = async () => {
    if (!story) return
    if (recorder.state !== 'recording') {
      setTurn(false)
      hush() // nor the buddy
      narration.stop() // never read aloud into the microphone
      clearTimeout(jingleTimer.current) // nor music
      celebration.current?.pause()
      setReading(null)
      setHelpWord(null)
      clearTimeout(autoTimer.current) // never open the card while the mic is on
      paused.current = new Set()
      sfx.click()
      await new Promise((r) => setTimeout(r, 120)) // let the click finish before the mic opens
      return recorder.start((stream) => live.start(stream)) // same mic for recording + live guide
    }
    if (stopping.current) return
    stopping.current = true
    live.stop()
    const { blob, durationS } = await recorder.stop().finally(() => (stopping.current = false))
    sfx.click() // mic is closed now: safe to play
    setChecking(true) // the live guide's words show at once (outcomes), the accurate result follows
    const instant = live.heard.size > 0
    if (instant) setTimeout(sfx.chime, 150) // feedback now, not after the ~2 s scoring
    try {
      const r = await api.read(story.id, blob, durationS, [...paused.current])
      setReading(r)
      setChecking(false) // the screen is free: saving the session happens behind
      // Confusion spotted in code (same letter missed twice, or a long stop then a miss):
      // after the praise, open the help card on that word, gently, once per story.
      const target = r.reteach as { index: number; reason: 'repeat' | 'pause' } | null | undefined
      if (target && !autoShown.current) {
        autoShown.current = true
        autoTimer.current = setTimeout(() => {
          setHelpTrigger(target.reason)
          setHelpWord(target.index)
        }, AUTO_RETEACH_MS)
      }
      // Warm spoken praise, matched to how it went; never a score for the child.
      const acc = r.words.length ? r.words_correct / r.words.length : 0
      const tier = acc >= 0.9 ? 'great' : acc >= 0.6 ? 'good' : 'try'
      setPraise(tier)
      if (!instant) sfx.chime()
      const praised = new Promise<void>((done) =>
        setTimeout(() => say(api.praiseUrl(lang, tier)).then(done), instant ? 0 : 350), // chime, then praise
      )
      if (tier === 'great')
        jingleTimer.current = setTimeout(() => (celebration.current = jingle('story_done', 0.5)), 2600) // after the praise
      // First reading of a story updates mastery once; later re-reads are practice only.
      if (!closed) {
        const c = await api.closeSession(story.id)
        finish(c, r.words_correct)
        const gained = c.changes.some((x) => x.after === 'mastered' || x.before === 'unseen')
        if (gained) setTimeout(sfx.sparkle, 900)
        // after the praise, the buddy says what moved forward: the level, bigger stories, new letters
        const lines = [
          c.stage_after.n > c.stage_before.n && (numbers ? levelUpUrl(lang, c.stage_after.n) : phraseUrl(lang, 'stop_up')),
          c.level_after > c.level_before && phraseUrl(lang, 'bigger_stories'),
          gained && phraseUrl(lang, 'new_letters'),
        ].filter((u): u is string => !!u)
        if (lines.length) praised.then(() => say(...lines)) // say() stays quiet if the mic reopened
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setChecking(false)
    }
  }

  // Stop the mic by itself when the child stops reading (see END_QUIET_MS / STOP_QUIET_MS).
  const onRecordRef = useRef(onRecord)
  onRecordRef.current = onRecord
  const heardRef = useRef(live.heard)
  heardRef.current = live.heard
  const lastWord = useMemo(
    () => (story?.sentences ?? []).join(' ').split(/\s+/).filter(Boolean).length - 1,
    [story?.sentences],
  )
  const quietMs = recorder.quietMs
  useEffect(() => {
    if (recorder.state !== 'recording') return
    const t = setInterval(() => {
      const q = quietMs()
      if (q == null) return // not a word yet: wait for the child
      const atEnd = lastWord >= 0 && heardRef.current.has(lastWord)
      if ((atEnd && q > END_QUIET_MS) || q > STOP_QUIET_MS) onRecordRef.current()
    }, 250)
    return () => clearInterval(t)
  }, [recorder.state, quietMs, lastWord])

  return (
    <main className="mx-auto box-content max-w-story px-4 pb-16 pt-4 md:px-8">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back"
        className="mb-4 flex size-tap-core items-center justify-center rounded-full text-ink-2 transition-colors duration-150 hover:bg-paper-sunken"
      >
        <ArrowLeft size={32} strokeWidth={1.75} />
      </button>

      {error === 'daily_limit' ? (
        <TimeUp lang={lang} />
      ) : error ? (
        <p className="rounded-lg border border-line bg-card p-8 text-child-label text-omitted">{error}</p>
      ) : choices ? (
        <StoryChoice
          lang={lang}
          choices={choices}
          onPick={(theme) => {
            setPicked(choices.find((c) => c.theme === theme) ?? null)
            load(theme)
          }}
        />
      ) : !story && waiting ? (
        <StoryWait lang={lang} choice={picked} units={units} />
      ) : story?.outcome === 'letters' ? (
        closed ? (
          <div className="flex justify-center">
            <button type="button" onClick={next} className="flex min-h-tap-core items-center gap-2 rounded-xl border-2 border-b-4 border-primary-hover bg-primary px-8 text-child-label font-bold text-on-primary">
              {lang === 'ne' ? 'अर्को' : 'Next'} <ArrowRight size={28} />
            </button>
          </div>
        ) : (
          <LetterPractice
            learnerId={learnerId}
            lang={lang}
            cards={(story.letters ?? []) as { unit: string; example: string; practising: boolean }[]}
            onClosed={(c) => finish(c, 0)}
          />
        )
      ) : (
        <StoryCard
          lang={lang}
          title={story?.title}
          sentences={story?.sentences}
          imageUrl={story?.image_url}
          imageStatus={story?.image_status}
          display={story?.display}
          wordPractice={story?.outcome === 'wordlist'}
          onWordTap={
            story
              ? (i) => {
                  setHelpTrigger('tap')
                  setHelpWord((cur) => (cur === i ? null : i))
                }
              : undefined
          }
          selectedWord={helpWord}
          onDismiss={() => setHelpWord(null)}
          wordPopover={
            story &&
            helpWord !== null && (
              <ReteachPanel
                key={helpWord}
                storyId={story.id}
                index={helpWord}
                lang={lang}
                onClose={() => setHelpWord(null)}
                onSuccess={(i) => setFixed((f) => new Set(f).add(i))}
                trigger={helpTrigger}
              />
            )
          }
          outcomes={outcomes}
          live={
            recorder.state === 'recording'
              ? { heard: live.heard, next: live.next }
              : narration.playing
                ? { heard: new Set<number>(), next: narration.word } // being read TO the child: glow only
                : undefined
          }
          footer={
            // 3 columns so nothing overlaps at phone width: read-to-me | mic | next
            <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
              {story && recorder.state !== 'recording' && !checking ? (
                <button
                  type="button"
                  onClick={narration.playing ? narration.stop : readToMe}
                  aria-label={narration.playing ? 'Stop reading to me' : 'Read to me'}
                  className="flex min-h-tap-core min-w-tap-core flex-col items-center justify-center gap-0.5 justify-self-start rounded-xl border-2 border-b-4 border-sky-edge bg-sky-soft px-3 py-1 text-child-label font-bold leading-tight text-ink active:translate-y-1 sm:flex-row sm:gap-2"
                >
                  {narration.playing ? <Square size={26} fill="currentColor" /> : <Volume2 size={28} strokeWidth={2} />}
                  {/* the label stays on phones too (icon over word): never an icon alone for a key action */}
                  <span className={`whitespace-nowrap text-body sm:text-child-label ${lang === 'ne' ? 'font-story-ne' : 'font-story-en'}`}>{lang === 'ne' ? 'सुनाउनुस्' : 'Read to me'}</span>
                </button>
              ) : (
                <span />
              )}
              <RecordButton
                state={checking ? 'checking' : recorder.state === 'recording' ? 'recording' : 'idle'}
                disabled={!story}
                invite={turn}
                onClick={onRecord}
              />
              {story && recorder.state !== 'recording' && !checking ? (
                <button
                  type="button"
                  onClick={next}
                  className="flex min-h-tap-core items-center gap-1 justify-self-end rounded-lg px-2 text-child-label font-semibold text-primary transition-colors duration-150 hover:bg-primary-soft"
                >
                  {lang === 'ne' ? 'अर्को' : 'Next'}
                  <ArrowRight size={32} strokeWidth={1.75} />
                </button>
              ) : (
                <span />
              )}
            </div>
          }
        />
      )}

      {praise && (
        <p aria-live="polite" className={`mx-auto mt-6 max-w-story text-center ${lang === 'ne' ? 'font-story-ne' : 'font-story-en'} text-child-title font-bold text-ink`}>
          {PRAISE[lang][praise]}
        </p>
      )}

      {closed && story && questions && !asked && (
        <div className="mx-auto mt-4 max-w-story">
          <QuestionCard storyId={story.id} lang={lang} sentences={story.sentences ?? []} questions={questions} onDone={() => setAsked(true)} />
        </div>
      )}

      {closed && today && asked && (
        <div className="mx-auto mt-4 max-w-story">
          <TodayNext learnerId={learnerId} lang={lang} />
        </div>
      )}

      {closed && (
        <div className="mx-auto mt-4 max-w-story">
          <LevelUpCard
            numbers={numbers}
            before={closed.stage_before}
            after={closed.stage_after}
            sizeUp={closed.level_after > closed.level_before}
            learned={closed.changes.filter((c) => c.after === 'mastered').map((c) => c.unit)}
            lang={lang}
          />
          {/* progress after every reading: how close the next stage is */}
          <div className="rounded-2xl border-2 border-b-4 border-line bg-card px-5 py-4 text-center">
            <StageBadge stage={closed.stage_after} lang={lang} variant="full" numbers={numbers} />
          </div>
        </div>
      )}

      {closed && closed.changes.length > 0 && (
        <div className="mx-auto mt-4 flex max-w-story flex-col gap-4 rounded-2xl border-2 border-b-4 border-line bg-card p-5">
          {(() => {
            const up = closed.changes.filter((c) => c.after === 'mastered' || c.before === 'unseen')
            const practise = closed.changes.filter((c) => !(c.after === 'mastered' || c.before === 'unseen'))
            const group = (label: string, items: typeof up, changed: 'promoted' | 'demoted') =>
              items.length > 0 && (
                <div>
                  <p className={`m-0 mb-2 ${lang === 'ne' ? 'font-story-ne' : 'font-story-en'} text-child-label font-semibold text-ink-2`}>{label}</p>
                  <div className="flex flex-wrap gap-3">
                    {items.map((c) => (
                      <UnitChip key={c.unit} unit={c.unit} size="lg" lang={lang} state={c.after as 'mastered' | 'practicing'} changed={changed} />
                    ))}
                  </div>
                </div>
              )
            return (
              <>
                {group(lang === 'ne' ? 'नयाँ अक्षर! पढ्न सक्छौ।' : 'New letters you can read!', up, 'promoted')}
                {group(lang === 'ne' ? 'अझ अभ्यास गरौँ:' : "Let's practise these:", practise, 'demoted')}
              </>
            )
          })()}
        </div>
      )}

      {story && story.outcome !== 'letters' && lang === 'ne' && (
        <EnglishGloss key={story.id} load={() => api.storyGloss(story.id)} />
      )}

      {story && story.outcome !== 'letters' && (
        <div className="mt-8">
          <button
            type="button"
            onClick={() => setShowLog((v) => !v)}
            className="mb-3 text-body text-ink-3 underline underline-offset-4 hover:text-ink-2"
          >
            {showLog ? 'Hide' : 'Show'} how this story was made
          </button>
          {showLog && (
            <div className="flex flex-col gap-3">
              {reading && <ReadingLog result={reading} />}
              <VerifierLog story={story} />
            </div>
          )}
          {recorder.error && <p className="mt-3 text-body text-omitted">Microphone: {recorder.error}</p>}
        </div>
      )}
    </main>
  )
}
