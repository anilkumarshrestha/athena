import { ArrowLeft, ArrowRight, Check, Sparkles, Volume2, X } from 'lucide-react'
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import type { components } from '../api-types'
import { api, type Language } from '../api'
import { PandaLoader } from '../components/RedPanda'
import { TimeUp } from '../components/TimeUp'
import { TodayNext } from '../components/TodayPath'
import { inToday, markDone } from '../today'
import { WordToken } from '../components/WordToken'
import { sfx } from '../sound'
import { Celebration } from '../components/Celebration'
import { hush, myAnswerUrl, phraseUrl, say as speak } from '../speech'

type Maths = components['schemas']['MathsOut']

// A maths word problem the child can read. The numbers and the answer come from code;
// the words were checked readable. Pictures to count; big number tiles; never "wrong":
// a miss dims that tile quietly and offers to count together.

const NE = '०१२३४५६७८९'
// × (level 6) is equal groups: a groups with b in each (athena/maths.py)
const MUL = '×'
// how many pictures the problem shows: all of them (+, ×), or the first number with some crossed out (−)
const shown = (m: Maths) => (m.op === '+' ? m.a + m.b : m.op === MUL ? m.a * m.b : m.a)
const num = (n: number, lang: Language) => (lang === 'ne' ? String(n).replace(/\d/g, (d) => NE[+d]) : String(n))
// "Count together" / "Step by step": real buttons a small finger can hit (DESIGN.md §4), not text links
const HINT =
  'flex min-h-tap items-center rounded-xl border-2 border-b-4 border-sky-edge bg-sky-soft px-4 text-ink active:translate-y-1'

export function MathsScreen({ learnerId, lang, onBack }: { learnerId: string; lang: Language; onBack: () => void }) {
  const [m, setM] = useState<Maths | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tried, setTried] = useState<number[]>([])
  const [solved, setSolved] = useState<number | null>(null)
  const [counting, setCounting] = useState(0) // pictures counted so far in "count together"
  const [levelUp, setLevelUp] = useState(false) // bigger numbers from the next problem
  // Teach the cat: on some problems the cat answers first and the child checks it.
  const [catSays, setCatSays] = useState<string | null>(null) // null: still asking the child
  const [steps, setSteps] = useState(-1) // step-by-step: hops shown so far (-1: closed)
  const isNe = lang === 'ne'
  const today = useMemo(() => inToday(), []) // opened from today's reading
  const font = isNe ? 'font-story-ne' : 'font-story-en'

  const load = useCallback(() => {
    setM(null)
    setTried([])
    setSolved(null)
    setCounting(0)
    setError(null)
    setCatSays(null)
    setSteps(-1)
    api
      .mathsStart(learnerId, lang)
      .then((x) => {
        setM(x)
        // the problem is read aloud; if the buddy answers first, it says its answer and asks
        speak(api.mathsAudioUrl(x.id), ...(x.cat_answer != null ? [myAnswerUrl(lang, x.cat_answer)] : []))
      })
      .catch((e) => setError(String(e.message ?? e)))
  }, [learnerId, lang])
  useEffect(load, [load])
  useEffect(() => hush, [])

  // Step by step: start at the first number, hop one at a time (+1 or −1), b hops, to "?".
  // ×: start at one group (b) and hop +b for each further group (skip counting), to "?".
  const mul = m?.op === MUL
  const hops = m ? (mul ? m.a - 1 : m.b) : 0
  const stepByStep = () => {
    if (!m) return
    setSteps(0)
    for (let i = 1; i < hops; i++) setTimeout(() => (setSteps(i), sfx.pop()), i * 700)
  }

  // ×: counts a whole group at a time (3, 6, 9 …), never 50 single taps
  const countTogether = (total: number) => {
    const by = m?.op === MUL ? m.b : 1
    setCounting(0)
    for (let i = 1; i * by <= total; i++) setTimeout(() => (setCounting(i * by), sfx.pop()), i * (by > 1 ? 900 : 550))
  }

  const answer = async (n: number) => {
    if (!m || solved !== null || tried.includes(n)) return
    const r = await api.mathsAnswer(m.id, n)
    setLevelUp(r.level_change === 'up') // a step down is never announced to the child
    if (r.correct) {
      if (today) markDone(learnerId, 'game') // one problem solved: today's game is done
      setSolved(n)
      sfx.chime()
      speak(phraseUrl(lang, 'maths_well_done'), ...(r.level_change === 'up' ? [phraseUrl(lang, 'maths_bigger')] : []))
    } else {
      setTried((t) => [...t, n]) // silent: no "wrong" sound
      if (r.answer != null) countTogether(shown(m))
    }
  }

  const judge = async (saysRight: boolean) => {
    if (!m) return
    const r = await api.mathsJudge(m.id, saysRight)
    const total = shown(m)
    if (r.cat_was_right && saysRight) {
      setCatSays(isNe ? 'हो! मैले ठीक भनेँ। धन्यवाद!' : 'Yes! I was right. Thank you!')
      if (today) markDone(learnerId, 'game')
      setSolved(m.cat_answer!)
      setLevelUp(r.result?.level_change === 'up')
      sfx.chime()
      speak(phraseUrl(lang, 'maths_cat_right'), ...(r.result?.level_change === 'up' ? [phraseUrl(lang, 'maths_bigger')] : []))
    } else if (!r.cat_was_right && !saysRight) {
      setCatSays(isNe ? 'हो, मैले गल्ती गरेँ! अब देखाउनुस् त!' : 'Oh, I made a mistake! Now you show me.')
      speak(phraseUrl(lang, 'maths_cat_wrong'))
    } else {
      setCatSays(isNe ? 'सँगै गनेर हेरौँ।' : "Let's count together and see.")
      speak(phraseUrl(lang, 'maths_count_see'))
      countTogether(total) // checking together, never "wrong"
    }
  }
  const asking = m?.cat_answer != null && catSays === null

  // a pictures, then (+) b more, or (−) the last b crossed out, or (×) a groups of b
  const pictures = m ? shown(m) : 0
  const pictureCap = mul ? 50 : 20 // groups stay countable at a glance; single pictures past 20 do not
  const takenFrom = m && m.op === '-' ? m.a - m.b : Infinity

  return (
    <main className="mx-auto box-content max-w-story px-4 pb-16 pt-4 md:px-8">
      {m && solved !== null && <Celebration key={m.id} buddyPic={m.buddy_picture ?? '/api/pictures/ne/बिरालो'} />}
      <button type="button" onClick={onBack} aria-label="Back" className="mb-4 flex size-tap-core items-center justify-center rounded-full text-ink-2 hover:bg-paper-sunken">
        <ArrowLeft size={32} strokeWidth={1.75} />
      </button>
      {error === 'daily_limit' ? (
        <TimeUp lang={lang} kind="play" />
      ) : error ? <p className="text-omitted">{error}</p> : null}
      {!m && !error && <div className="flex justify-center p-12"><PandaLoader label="Making a problem" /></div>}

      {m && (
        <article className="rounded-2xl border-2 border-b-4 border-line bg-card p-4 sm:p-6">
          {/* the speaker floats, so the problem keeps the card's width on phones (it wrapped a word a line) */}
          <div className="mb-4 flow-root">
            <button type="button" aria-label="Read it to me" onClick={() => speak(api.mathsAudioUrl(m.id))}
              className="float-right mb-2 ml-3 flex size-tap-core items-center justify-center rounded-xl border-2 border-b-4 border-sky-edge bg-sky-soft text-ink active:translate-y-1">
              <Volume2 size={28} />
            </button>
            <div className={`${font} story-spacing text-story-md`}>
              {m.display.map((line, i) => (
                <p key={i} className="m-0">
                  {line.map((w, j) => (
                    <Fragment key={j}>
                      {j > 0 && ' '}
                      <WordToken text={w.text} lang={lang} />
                    </Fragment>
                  ))}
                </p>
              ))}
            </div>
          </div>

          {/* pictures to count only while counting helps (up to 20); bigger sums are numbers */}
          {m.picture_url && mul && pictures <= pictureCap && (
            <div className="mb-6 flex flex-wrap gap-3" aria-label={`${m.a} ${m.op} ${m.b}`}>
              {Array.from({ length: m.a }, (_, g) => {
                const counted = counting >= (g + 1) * m.b
                return (
                  <div key={g} className={`relative flex flex-wrap gap-1 rounded-xl border-2 bg-paper-sunken p-2 ${counted ? 'border-sun' : 'border-line'}`}>
                    {Array.from({ length: m.b }, (_, i) => (
                      <img key={i} src={m.picture_url!} alt="" className="size-10 rounded-md object-cover" />
                    ))}
                    {counted && (
                      <span className="absolute -right-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-sun px-1 font-mono text-caption font-bold text-on-sun">
                        {num((g + 1) * m.b, lang)}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          )}
          {m.picture_url && !mul && pictures <= pictureCap && (
            <div className="mb-6 flex flex-wrap items-center gap-2 rounded-xl bg-paper-sunken p-3" aria-label={`${m.a} ${m.op} ${m.b}`}>
              {Array.from({ length: pictures }, (_, i) => {
                const gone = i >= takenFrom
                const gap = m.op === '+' && i === m.a
                return (
                  <Fragment key={i}>
                    {gap && <span className="px-1 font-mono text-stat text-ink-3">+</span>}
                    <span className={`relative inline-block size-14 ${gone ? 'opacity-40' : ''}`}>
                      <img src={m.picture_url!} alt="" className={`size-14 rounded-lg object-cover ${counting > i ? 'ring-4 ring-sun' : ''}`} />
                      {gone && <span aria-hidden className="absolute left-0 top-1/2 h-1 w-full -rotate-45 rounded bg-ink-2" />}
                      {counting > i && (
                        <span className="absolute -right-1 -top-1 flex size-6 items-center justify-center rounded-full bg-sun font-mono text-caption font-bold text-on-sun">
                          {num(i + 1, lang)}
                        </span>
                      )}
                    </span>
                  </Fragment>
                )
              })}
            </div>
          )}

          {m.cat_answer != null && (
            <div className="mb-5 flex items-center gap-4">
              <div className="size-16 shrink-0 overflow-hidden rounded-full border-4 border-sun bg-paper-sunken">
                <img src={m.buddy_picture ?? '/api/pictures/ne/बिरालो'} alt="" className="size-full object-cover" />
              </div>
              <div className={`rounded-2xl bg-sun-soft px-4 py-3 ${font} text-child-label font-semibold`}>
                {catSays ?? (
                  <>
                    {isNe ? 'मेरो उत्तर' : 'My answer'}: <span className="font-mono text-stat">{num(m.cat_answer, lang)}</span>.{' '}
                    {isNe ? 'ठीक हो?' : 'Am I right?'}
                  </>
                )}
              </div>
            </div>
          )}
          {asking && (
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => judge(true)}
                className={`flex min-h-20 items-center justify-center gap-2 rounded-2xl border-2 border-b-4 border-line bg-card ${font} text-child-label font-bold active:translate-y-1`}>
                <Check size={32} /> {isNe ? 'ठीक छ' : 'Right'}
              </button>
              <button type="button" onClick={() => judge(false)}
                className={`flex min-h-20 items-center justify-center gap-2 rounded-2xl border-2 border-b-4 border-line bg-card ${font} text-child-label font-bold active:translate-y-1`}>
                <X size={32} /> {isNe ? 'ठीक छैन' : 'Not right'}
              </button>
            </div>
          )}

          <div className={`grid grid-cols-4 gap-2 sm:gap-3 ${asking ? 'hidden' : ''}`}>
            {m.choices.map((n) => {
              const right = solved === n
              const missed = tried.includes(n)
              return (
                <button key={n} type="button" disabled={missed || solved !== null} onClick={() => answer(n)}
                  className={`flex min-h-tap-core items-center justify-center rounded-2xl border-2 border-b-4 font-mono text-[44px] font-bold transition-colors duration-150 active:translate-y-1 ${
                    right ? 'border-leaf-edge bg-leaf text-on-primary' : missed ? 'border-line bg-paper-sunken text-ink-4' : 'border-line bg-card text-ink hover:bg-paper-sunken'
                  }`}>
                  {num(n, lang)}
                  {right && <span className="ml-1 text-[28px]">✓</span>}
                </button>
              )
            })}
          </div>

          {steps >= 0 && solved === null && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 font-mono text-stat tabular-nums" aria-label="step by step">
              <span className="rounded-lg border-2 border-primary bg-primary-soft px-3 py-1">{num(mul ? m.b : m.a, lang)}</span>
              {Array.from({ length: hops }, (_, i) => (
                <Fragment key={i}>
                  <span className="text-caption text-ink-3">
                    {mul ? `+${num(m.b, lang)}` : m.op === '+' ? (isNe ? '+१' : '+1') : isNe ? '−१' : '−1'}
                  </span>
                  <span className={`rounded-lg border-2 px-3 py-1 ${i <= steps ? 'border-line-strong bg-card' : 'border-dashed border-line text-ink-4'}`}>
                    {i === hops - 1 ? '?' : i <= steps ? num(mul ? m.b * (i + 2) : m.op === '+' ? m.a + i + 1 : m.a - i - 1, lang) : '·'}
                  </span>
                </Fragment>
              ))}
            </div>
          )}

          <div aria-live="polite" className={`mt-5 min-h-10 text-center ${font} text-child-label font-semibold`}>
            {solved !== null && <span className="text-correct">{isNe ? 'धेरै राम्रो!' : 'Well done!'}</span>}
            {solved !== null && levelUp && (
              <span className="mt-2 flex items-center justify-center gap-2 text-ink">
                <Sparkles size={24} className="text-sun" /> {isNe ? 'अब ठूला अङ्क!' : 'Bigger numbers next!'}
              </span>
            )}
            {solved === null && tried.length > 0 && (
              <span className="flex flex-wrap items-center justify-center gap-4">
                {pictures <= pictureCap && (
                  <button type="button" onClick={() => countTogether(pictures)} className={HINT}>
                    {isNe ? 'सँगै गनौँ!' : "Let's count together!"}
                  </button>
                )}
                {hops >= 1 && hops <= 10 && (
                  <button type="button" onClick={stepByStep} className={HINT}>
                    {isNe ? 'एक-एक गरेर' : 'Step by step'}
                  </button>
                )}
              </span>
            )}
          </div>

          {solved !== null && today && (
            <div className="mt-2">
              <TodayNext learnerId={learnerId} lang={lang} />
            </div>
          )}
          {solved !== null && !today && (
            <div className="mt-2 flex justify-end">
              <button type="button" onClick={load} className="flex min-h-tap-core items-center gap-2 rounded-xl border-2 border-b-4 border-primary-hover bg-primary px-6 text-child-label font-bold text-on-primary active:translate-y-1">
                {isNe ? 'अर्को' : 'Next'} <ArrowRight size={28} />
              </button>
            </div>
          )}
        </article>
      )}
    </main>
  )
}
