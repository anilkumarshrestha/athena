import { Celebration } from '../components/Celebration'
import { ArrowLeft, ArrowRight, Eye, Volume2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { components } from '../api-types'
import { api, type Language } from '../api'
import { PandaLoader } from '../components/RedPanda'
import { TimeUp } from '../components/TimeUp'
import { TodayNext } from '../components/TodayPath'
import { inToday, markDone } from '../today'
import { SpeakButton } from '../components/SpeakButton'
import { hush, learnerPhraseUrl, phraseUrl, say as speak, useSayOnShow } from '../speech'
import { WordToken } from '../components/WordToken'
import { jingle, preloadJingle, sfx } from '../sound'
import { useNarration } from '../hooks/useNarration'

type Teach = components['schemas']['TeachOut']

// Teach the buddy (athena/teach.py): the cat reads a story the child already read, with a few
// words wrong, chosen in code from this child's own confusions. The child points them out
// and hears each word said properly. The child is the teacher; nothing here is ever "wrong".

const T = {
  ne: {
    hello: 'म यो कथा पढ्छु। मेरो गल्ती समात्न सक्छौ?',
    read: (b: string) => `${b} पढ्छ`,
    found: (n: number, of: number) => `${n}/${of} गल्ती भेटियो`,
    thanks: (w: string) => `धन्यवाद! यो "${w}" हो।`,
    notThis: 'यो त मैले ठीक पढेँ जस्तो लाग्छ। फेरि सुन्नुस्!',
    showMe: 'मलाई देखाउनुस्',
    done: 'तिमी राम्रो शिक्षक हौ!',
    tap: 'मैले कुन शब्दमा गल्ती गरेँ? थिच्नुहोस्!',
    again: 'फेरि सिकाऊ',
    first: (b: string) => `पहिले एउटा कथा पढ्नुस्, अनि ${b}लाई सिकाउन आउनुस्।`,
  },
  en: {
    hello: "I'll read this story. Can you catch my mistakes?",
    read: (b: string) => `${b} reads`,
    found: (n: number, of: number) => `${n} of ${of} mistakes found`,
    thanks: (w: string) => `Thank you! It's "${w}".`,
    notThis: 'I think I read that one right. Listen again!',
    showMe: 'Show me',
    done: "You're a great teacher!",
    tap: 'Tap the words I read wrong!',
    again: 'Teach again',
    first: (b: string) => `Read a story first, then come and teach the ${b}.`,
  },
} as const

export function TeachScreen({ learnerId, lang, onBack }: { learnerId: string; lang: Language; onBack: () => void }) {
  const [t, setT] = useState<Teach | null>(null)
  useEffect(() => preloadJingle('cat'), [])
  const [error, setError] = useState<string | null>(null)
  const [found, setFound] = useState<number[]>([])
  const [cheer, setCheer] = useState(0) // a caught mistake: confetti and the buddy's cheer
  const [shown, setShown] = useState<number[]>([]) // revealed by "show me"
  const [say, setSay] = useState<string>('')
  const [misses, setMisses] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [heardRead, setHeardRead] = useState(false) // the buddy has read the story: now "tap my mistakes"
  // The buddy reads sentence by sentence with word timings: the word being said lights up.
  const narration = useNarration(t?.id, api.teachNarration)
  const audio = useRef<HTMLAudioElement | null>(null)
  const tx = T[lang]
  const today = useMemo(() => inToday(), []) // opened from today's reading
  const buddy = lang === 'ne' ? (t?.buddy_ne ?? 'साथी') : (t?.buddy_en ?? 'buddy')
  const font = lang === 'ne' ? 'font-story-ne' : 'font-story-en'

  const load = useCallback(() => {
    setT(null)
    setError(null)
    setFound([])
    setShown([])
    setMisses(0)
    setSay('')
    setHeardRead(false)
    api
      .teachStart(learnerId, lang)
      .then(setT)
      .catch((e) => setError(String(e.message ?? e)))
  }, [learnerId, lang])
  useEffect(load, [load])
  useEffect(() => () => (audio.current?.pause(), hush()), [])

  // The buddy asks out loud, reads the story with its mistakes, then asks for the taps
  // (only when the reading ran to the end: a tap or leaving stops it).
  const tid = t?.id
  const readStory = narration.play
  const stopReading = narration.stop
  useEffect(() => {
    if (!tid) return
    let on = true
    speak(phraseUrl(lang, 'teach_hello'))
      .then(() => (on ? readStory() : false))
      .then((ok) => {
        if (!ok || !on) return
        setHeardRead(true)
        speak(phraseUrl(lang, 'teach_tap'))
      })
    return () => {
      on = false
      stopReading()
    }
  }, [tid, lang, readStory, stopReading])
  // "Read a story first, then come and teach the dog." (with this child's own buddy)
  useSayOnShow(error?.startsWith('read a story') && learnerPhraseUrl(learnerId, lang, 'teach_first'))

  const play = (url: string) => {
    hush() // the buddy's word replaces any instruction still playing
    narration.stop() // and its reading, when the child taps mid-story
    audio.current?.pause()
    const a = new Audio(url)
    audio.current = a
    setPlaying(true)
    a.onended = () => setPlaying(false)
    a.play().catch(() => setPlaying(false))
  }

  const done = t != null && found.length >= t.mistakes

  const tap = async (index: number) => {
    if (!t || done || found.includes(index)) return
    const r = await api.teachTap(t.id, index)
    if (r.caught) {
      setFound(r.found)
      setSay(tx.thanks(r.word ?? ''))
      sfx.chime()
      setCheer((n) => n + 1)
      setTimeout(() => play(api.teachWordAudioUrl(t.id, index)), 300) // the word, said properly
      if (r.left === 0) {
        if (today) markDone(learnerId, 'game') // today's game: done
        setTimeout(() => jingle('cat'), 1400) // all the cat's mistakes caught
        setTimeout(() => speak(phraseUrl(lang, 'teach_done')), 2600)
      }
    } else {
      setMisses((m) => m + 1)
      setSay(tx.notThis) // gentle: no "wrong" sound, just the buddy's voice
      speak(phraseUrl(lang, 'teach_not_this'))
    }
  }

  return (
    <main className="mx-auto box-content max-w-story px-4 pb-16 pt-4 md:px-8">
      {cheer > 0 && <Celebration key={cheer} buddyPic={t?.cat_picture ?? undefined} />}
      <button type="button" onClick={onBack} aria-label="Back" className="mb-4 flex size-tap-core items-center justify-center rounded-full text-ink-2 hover:bg-paper-sunken">
        <ArrowLeft size={32} strokeWidth={1.75} />
      </button>

      {error === 'daily_limit' ? (
        <TimeUp lang={lang} kind="play" />
      ) : error ? (
        <p className={`rounded-2xl border-2 border-line bg-card p-8 ${font} text-child-label text-ink-2`}>
          {error.startsWith('read a story') ? tx.first(buddy) : error}
        </p>
      ) : !t ? (
        <div className="flex justify-center p-12"><PandaLoader /></div>
      ) : (
        <article className="rounded-2xl border-2 border-b-4 border-line bg-card p-4 sm:p-6">
          {/* the buddy (speaker under it) and what it says: the bubble keeps the width on phones */}
          <div className="mb-5 flex items-start gap-3 sm:gap-4">
            <div className="flex shrink-0 flex-col items-center gap-2">
            <div className="size-tap shrink-0 overflow-hidden rounded-full border-4 border-sun bg-paper-sunken sm:size-20">
              {t.cat_picture && <img src={t.cat_picture} alt="" className="size-full object-cover" />}
            </div>
            {/* hear the buddy's line again (the "thank you" line is the word itself, replayed by tapping it) */}
            {(done || say === tx.notThis || !say) && (
              <SpeakButton urls={[phraseUrl(lang, done ? 'teach_done' : say ? 'teach_not_this' : heardRead ? 'teach_tap' : 'teach_hello')]} />
            )}
            </div>
            <p aria-live="polite" className={`m-0 min-w-0 flex-1 rounded-2xl bg-sun-soft px-4 py-3 ${font} text-child-label font-semibold`}>
              {done ? tx.done : say || (heardRead ? tx.tap : tx.hello)}
            </p>
          </div>

          {/* each word is a button: tapping words is the whole game (DESIGN.md §6.1 tile) */}
          <div className={`${font} mb-5 flex flex-col gap-3 text-story-md`}>
            {t.display.map((line, i) => (
              <p key={i} className="m-0 flex flex-wrap gap-2">
                {line.map((w, j) => {
                  const idx = w.indices.length === 1 ? w.indices[0] : null
                  const caught = idx != null && found.includes(idx)
                  return (
                    <WordToken
                      key={j}
                      look="tile"
                      text={w.text}
                      lang={lang}
                      outcome={caught ? 'self_corrected' : idx != null && shown.includes(idx) ? 'substituted' : 'pending'}
                      active={narration.word != null && w.indices.includes(narration.word)} // being said now
                      onTap={idx != null && !done ? () => tap(idx) : undefined}
                    />
                  )
                })}
              </p>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="button" onClick={() => (hush(), narration.play().then((ok) => ok && setHeardRead(true)))} disabled={playing || narration.playing}
              className="flex min-h-tap-core items-center gap-2 rounded-xl border-2 border-b-4 border-sky-edge bg-sky-soft px-5 text-child-label font-bold text-ink active:translate-y-1 disabled:opacity-60">
              <Volume2 size={28} /> <span className={font}>{tx.read(buddy)}</span>
            </button>
            <span className={`${font} font-mono text-child-label tabular-nums text-ink-2`}>{tx.found(found.length, t.mistakes)}</span>
          </div>

          {!done && misses >= 2 && shown.length === 0 && (
            <button type="button" onClick={() => setShown([-1])}
              className="mt-4 flex min-h-tap items-center gap-2 rounded-xl border-2 border-line-strong bg-card px-4 text-child-label text-ink-2">
              <Eye size={24} /> <span className={font}>{tx.showMe}</span>
            </button>
          )}
          {shown.length > 0 && !done && (
            <p className={`mt-4 ${font} text-body text-ink-2`}>
              {lang === 'ne' ? `${buddy}ले फरक पढेका शब्द:` : `The ${buddy} read these differently:`}{' '}
              <ShowMe id={t.id} lang={lang} onShow={setShown} />
            </p>
          )}

          {done && today && (
            <div className="mt-5">
              <TodayNext learnerId={learnerId} lang={lang} />
            </div>
          )}
          {done && !today && (
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={load}
                className="flex min-h-tap-core items-center gap-2 rounded-xl border-2 border-b-4 border-primary-hover bg-primary px-6 text-child-label font-bold text-on-primary active:translate-y-1">
                <span className={font}>{tx.again}</span> <ArrowRight size={28} />
              </button>
            </div>
          )}
        </article>
      )}
    </main>
  )
}

// "Show me": the child still taps each word to hear it said properly, so the round ends the
// same way as when they find them alone. The remaining words are marked in the story.
function ShowMe({ id, lang, onShow }: { id: string; lang: Language; onShow: (idx: number[]) => void }) {
  useEffect(() => {
    api.teachHints(id).then((r) => onShow(r.left)).catch(() => {})
  }, [id, onShow])
  return <span className="text-ink-3">{lang === 'ne' ? 'माथि हेर, अनि थिच।' : 'look above, then tap them.'}</span>
}
