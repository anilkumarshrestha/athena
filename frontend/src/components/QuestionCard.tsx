import { Check, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, type Language } from '../api'
import { sfx } from '../sound'
import { phraseUrl, say, useSayOnShow } from '../speech'
import { SpeakButton } from './SpeakButton'

export type Question = { k: number; question: string; options: { word: string; picture_url?: string | null }[] }

const TEXT = {
  ne: { title: 'कथामा के भयो?', yes: 'हो!', look: 'सँगै फेरि हेरौँ।' },
  en: { title: 'What happened in the story?', yes: 'Yes!', look: "Let's look back together." },
} as const

// DESIGN.md §6.17: after the first reading, the buddy asks 1-3 questions aloud; the child taps a
// word (with a picture only when they can't read that word yet). A miss shows the sentence with the answer ("let's look back") and lets them try again.
// Only the first tap counts (the server records it). No score is shown to the child.
export function QuestionCard({
  storyId,
  lang,
  sentences,
  questions,
  onDone,
  answer = api.answerQuestion,
}: {
  storyId: string
  lang: Language
  sentences: string[]
  questions: Question[]
  onDone?: () => void
  answer?: typeof api.answerQuestion
}) {
  const [i, setI] = useState(0)
  const [wrong, setWrong] = useState<Set<string>>(new Set())
  const [right, setRight] = useState<string | null>(null)
  const [lookBack, setLookBack] = useState<number | null>(null)
  const q = questions[i]
  const audio = q ? api.questionAudioUrl(storyId, q.k) : null
  useSayOnShow(audio)
  useEffect(() => {
    if (q === undefined && questions.length) onDone?.()
  }, [q, questions.length, onDone])
  if (!q) return null
  const t = TEXT[lang]
  const font = lang === 'ne' ? 'font-story-ne' : 'font-story-en'

  const tap = async (word: string) => {
    if (right || wrong.has(word)) return
    sfx.pop()
    try {
      const r = await answer(storyId, q.k, word)
      if (r.correct) {
        setRight(word)
        sfx.chime()
        setTimeout(() => {
          setRight(null)
          setWrong(new Set())
          setLookBack(null)
          setI((n) => n + 1)
        }, 1400)
      } else {
        setWrong((w) => new Set(w).add(word))
        setLookBack(r.sentence)
        say(phraseUrl(lang, 'look_back'))
      }
    } catch {
      setI((n) => n + 1) // never stuck on a question
    }
  }

  return (
    <section className="rounded-2xl border-2 border-b-4 border-line bg-card p-5" aria-live="polite">
      <div className="mb-3 flex items-center justify-between gap-3">
        <ol className="m-0 flex list-none items-center gap-2 p-0" aria-label={`${i + 1} / ${questions.length}`}>
          {questions.map((x, n) => (
            <li
              key={x.k}
              className={`flex size-8 items-center justify-center rounded-full ${
                n < i ? 'bg-leaf text-on-primary' : n === i ? 'bg-card ring-4 ring-sun' : 'border-2 border-dashed border-line-strong'
              }`}
            >
              {n < i && <Check size={16} strokeWidth={3} />}
            </li>
          ))}
        </ol>
        {audio && <SpeakButton urls={[audio]} />}
      </div>
      <p className={`m-0 mb-1 ${font} text-body font-semibold text-ink-3`}>{t.title}</p>
      <p className={`m-0 mb-4 ${font} text-child-label font-bold text-ink`}>{q.question}</p>
      <div className="grid grid-cols-3 gap-3">
        {q.options.map((o) => {
          const isRight = right === o.word
          const isWrong = wrong.has(o.word)
          return (
            <button
              key={o.word}
              type="button"
              onClick={() => tap(o.word)}
              disabled={isWrong}
              aria-label={o.word}
              className={`relative flex min-h-tap-core flex-col items-center justify-center gap-2 rounded-xl border-2 border-b-4 bg-card p-2 transition-transform duration-150 active:translate-y-1 ${
                isRight ? 'border-correct' : isWrong ? 'border-line opacity-50' : 'border-line'
              }`}
            >
              {o.picture_url && <img src={o.picture_url} alt="" className="aspect-square w-full rounded-lg object-cover" />}
              <span className={`${font} ${o.picture_url ? 'text-body' : 'py-3 text-child-label'} font-semibold text-ink`}>{o.word}</span>
              {isRight && (
                <span className="absolute right-1 top-1 flex items-center gap-1 rounded-full bg-correct px-2 py-0.5 text-body font-bold text-on-primary">
                  <Check size={18} strokeWidth={3} /> {t.yes}
                </span>
              )}
              {isWrong && (
                <span className="absolute right-1 top-1 flex size-8 items-center justify-center rounded-full bg-omitted text-on-primary">
                  <X size={18} strokeWidth={3} />
                </span>
              )}
            </button>
          )
        })}
      </div>
      {lookBack !== null && sentences[lookBack] && (
        <div className="mt-4 rounded-lg border-l-4 border-sun-edge bg-sun-soft px-4 py-3">
          <p className={`m-0 mb-1 ${font} text-body font-semibold text-on-sun`}>{t.look}</p>
          <p className={`m-0 ${font} text-child-label text-ink`}>{sentences[lookBack]}</p>
        </div>
      )}
    </section>
  )
}
