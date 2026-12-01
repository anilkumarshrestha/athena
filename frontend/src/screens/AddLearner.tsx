import { RedPanda } from '../components/RedPanda'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { useState } from 'react'
import { api } from '../api'
import { SpeakButton } from '../components/SpeakButton'
import { sfx } from '../sound'
import { phraseUrl, useSayOnShow, type PhraseKey } from '../speech'
import { bi, uiLang } from '../ui'
import { ACTIVITIES, AGES, ANIMALS, AVATARS, FOODS, GENDERS, LANGS, SETTINGS, pic, type Create, type Friend, type Tile } from '../profileChoices'
import { FriendsInput, cleanFriends, friendsOk } from '../components/FriendsInput'
import { NepaliNameNote, useNepaliName } from '../nepaliName'

// Onboarding, one question per screen (like Duolingo ABC): the reading buddy asks, the
// grown-up and child tap big picture tiles, a bar shows how far along they are. Every answer
// is a fixed choice (they reach the model prompt); first name only, a general setting, no
// exact place (PLAN §11). Then the card check finds where to start.

// The daily time, chosen by the grown-up: it is also the daily time limit (one setting).
const GOALS: Tile<NonNullable<Create['daily_goal']>>[] = [
  { id: '15', ne: '१५ मिनेट', en: '15 min' },
  { id: '30', ne: '३० मिनेट', en: '30 min' },
  { id: '60', ne: '६० मिनेट', en: '60 min' },
  { id: '0', ne: 'सीमा छैन', en: 'No limit' },
]

type Answers = {
  nameNe: string; nameEn: string
  gender?: Create['gender']; age?: Create['age']; languages?: Create['languages']
  animal?: Create['favorite_animal']; food?: Create['favorite_food']; activity?: Create['activity']
  setting?: Create['setting']; goal?: Create['daily_goal']; avatar?: Create['avatar']
  friends: Friend[]
}

type Step = { key: keyof Answers | 'hello' | 'name' | 'done'; ne: string; en: string }
const STEPS: Step[] = [
  { key: 'hello', ne: 'नमस्ते! म तिम्रो पढ्ने साथी। सँगै पढौँ!', en: "Hi! I'm your reading buddy. Let's read together!" },
  { key: 'name', ne: 'तिम्रो नाम के हो?', en: "What's your name?" },
  { key: 'avatar', ne: 'आफ्नो चित्र छान्नुस्!', en: 'Pick your picture!' },
  { key: 'gender', ne: 'तिमी छोरा कि छोरी?', en: 'Are you a boy or a girl?' },
  { key: 'age', ne: 'तिमी कति वर्षको भयौ?', en: 'How old are you?' },
  { key: 'languages', ne: 'कुन भाषा पढ्न सिक्ने?', en: 'Which language will you learn to read?' },
  { key: 'animal', ne: 'तिमीलाई कुन जनावर मन पर्छ?', en: 'Which animal do you like best?' },
  { key: 'food', ne: 'कुन खाना मन पर्छ?', en: 'Which food do you like best?' },
  { key: 'activity', ne: 'के गर्न मन पर्छ?', en: 'What do you love doing?' },
  { key: 'friends', ne: 'तिम्रा मिल्ने साथी को को हुन्?', en: 'Who are your best friends?' },
  { key: 'setting', ne: 'तिमी कहाँ बस्छौ?', en: 'Where do you live?' },
  { key: 'goal', ne: 'दिनमा कति बेर पढ्ने?', en: 'How long will you read each day?' },
  { key: 'done', ne: 'सबै तयार! अब तिमीले कुन अक्षर चिन्छौ, हेरौँ।', en: "All set! Now let's see which letters you know." },
]
const TILES: Partial<Record<Step['key'], Tile<string>[]>> = {
  avatar: AVATARS, gender: GENDERS, age: AGES, languages: LANGS, animal: ANIMALS, food: FOODS,
  activity: ACTIVITIES, setting: SETTINGS, goal: GOALS,
}
// grown-up notes, small, under the question
const NOTE: Partial<Record<Step['key'], string>> = {
  hello: 'A grown-up helps set this up: about a minute. First name only; every answer is a fixed choice.',
  avatar: "It shows on the child's card, so they can find themselves without reading.",
  gender: 'Nepali verbs change with it (राम गयो, सीता गइन्), so stories read right.',
  age: 'The youngest start with the shortest stories.',
  animal: 'Stories will often be about it, and it becomes the reading buddy the child teaches.',
  activity: 'Stories will sometimes be about it, too.',
  friends: 'Up to 3, first names only. Fill Nepali, English or both: a friend is in stories of the script given. Skip if you like; change it any time in For grown-ups.',
  setting: 'Only a general setting, never an exact place.',
  goal: "For the grown-up: the daily time limit. After it, the child sees \"see you tomorrow\". Change it any time in For grown-ups.",
}

export function AddLearner({ onDone, onBack }: { onDone: (learnerId: string, languages: string) => void; onBack: () => void }) {
  const [i, setI] = useState(0)
  const [a, setA] = useState<Answers>({ nameNe: '', nameEn: '', friends: [{ name_ne: '', name_en: '', gender: 'unspecified' }] })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const nepali = useNepaliName(a.nameEn, a.nameNe, (v) => setA((x) => ({ ...x, nameNe: v })))
  const step = STEPS[i]
  const tiles = TILES[step.key]
  const buddyPic = ANIMALS.find((b) => b.id === a.animal)?.pic ?? pic('बिरालो') // the buddy is the animal they pick
  const nameOk = /^[A-Za-z][A-Za-z ]*$/.test(a.nameEn.trim()) && /^[ऀ-ॿ ]+$/.test(a.nameNe.trim())
  // the buddy asks out loud, in the interface language (a pre-reader can't read the bubble)
  const question = phraseUrl(uiLang() === 'en' ? 'en' : 'ne', `ob_${step.key}` as PhraseKey)
  useSayOnShow(question)

  const next = () => setI((n) => Math.min(n + 1, STEPS.length - 1))
  const back = () => (i === 0 ? onBack() : setI(i - 1))

  const pick = (id: string) => {
    setA((x) => ({ ...x, [step.key]: id }))
    setTimeout(next, 280) // one tap answers: on to the next question
  }

  const finish = async () => {
    setSaving(true)
    setError(null)
    try {
      const learner = await api.createLearner({
        name_ne: a.nameNe.trim(),
        name_en: a.nameEn.trim(),
        gender: a.gender ?? 'unspecified',
        age: a.age ?? null,
        languages: a.languages ?? 'both',
        favorite_animal: a.animal ?? 'cat',
        favorite_food: a.food ?? 'dal_bhat',
        activity: a.activity ?? null,
        setting: a.setting ?? 'hills',
        daily_goal: a.goal ?? '30',
        avatar: a.avatar ?? null, // none chosen: the server gives a steady default
        friends: cleanFriends(a.friends),
        start: 'beginner', // the card check right after sets the real starting point
      })
      sfx.sparkle()
      onDone(learner.id, a.languages ?? 'both')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setSaving(false)
    }
  }

  const input = 'min-h-16 w-full rounded-xl border-2 border-line-strong bg-card px-4 text-child-label focus-visible:border-primary'
  const chosen = step.key !== 'friends' && step.key in a ? (a[step.key as keyof Answers] as string | undefined) : undefined

  return (
    <main className="mx-auto box-content max-w-story px-4 pb-16 pt-4 md:px-8">
      {/* back + progress */}
      <div className="mb-6 flex items-center gap-3">
        <button type="button" onClick={back} aria-label="Back" className="flex size-tap-core shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-paper-sunken">
          <ArrowLeft size={28} strokeWidth={1.75} />
        </button>
        <div className="h-4 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={STEPS.length - 1} aria-valuenow={i}>
          <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${(i / (STEPS.length - 1)) * 100}%` }} />
        </div>
      </div>

      {/* the first hello: the red panda waves, above the bubble so the bubble keeps its width (§6.27) */}
      {step.key === 'hello' && <div className="mb-2 flex justify-center"><RedPanda mood="waving" size="md" label={step.en} /></div>}
      {/* the buddy asks */}
      <div className="mb-6 flex items-center gap-4">
        {step.key !== 'hello' && (
          <div className="size-20 shrink-0 overflow-hidden rounded-full border-4 border-sun bg-paper-sunken">
            <img src={buddyPic} alt="" className="size-full object-cover" />
          </div>
        )}
        <div className="min-w-0 flex-1 rounded-2xl bg-sun-soft px-5 py-3">
          <p className="m-0 font-story-ne text-child-label font-bold">{step.key === 'done' && a.nameNe ? `${a.nameNe}, ${step.ne}` : step.ne}</p>
          <p className="m-0 text-body text-ink-2">{step.en}</p>
        </div>
        <SpeakButton urls={[question]} />
      </div>
      {NOTE[step.key] && <p className="m-0 mb-6 text-small text-ink-3">{NOTE[step.key]}</p>}

      {step.key === 'hello' && (
        <button type="button" onClick={next} className="flex min-h-16 w-full items-center justify-center gap-2 rounded-xl border-b-4 border-primary-hover bg-primary text-child-label font-bold text-on-primary active:translate-y-1">
          {bi("सुरु गरौँ", "Start")} <ArrowRight size={26} />
        </button>
      )}

      {step.key === 'name' && (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-h3 font-semibold">Name (English)</span>
              <input className={`${input} font-story-en`} value={a.nameEn} onChange={(e) => setA((x) => ({ ...x, nameEn: e.target.value }))}
                onBlur={nepali.onEnglishBlur} placeholder="Sita" maxLength={20} />
            </label>
            <label className="block">
              <span className="mb-2 block text-h3 font-semibold">नाम (नेपालीमा)</span>
              <input className={`${input} font-story-ne`} value={a.nameNe} onChange={(e) => setA((x) => ({ ...x, nameNe: e.target.value }))} placeholder="सीता" lang="ne" maxLength={20} />
              <NepaliNameNote pending={nepali.pending} filled={nepali.filled} />
            </label>
          </div>
          <button type="button" disabled={!nameOk} onClick={next}
            className="flex min-h-16 w-full items-center justify-center gap-2 rounded-xl border-b-4 border-primary-hover bg-primary text-child-label font-bold text-on-primary active:translate-y-1 disabled:border-ink-3 disabled:bg-ink-4">
            {bi("अगाडि", "Next")} <ArrowRight size={26} />
          </button>
          <p className="m-0 mt-2 text-small text-ink-3">First name only. Type it in English (A–Z); the Nepali spelling is filled in for you to check.</p>
        </>
      )}

      {step.key === 'friends' && (
        <>
          <FriendsInput value={a.friends} onChange={(friends) => setA((x) => ({ ...x, friends }))} />
          <div className="mt-6 flex items-center gap-3">
            <button type="button" onClick={() => { setA({ ...a, friends: [] }); next() }}
              className="flex min-h-tap-core items-center rounded-xl px-4 text-child-label font-semibold text-ink-2 hover:bg-paper-sunken">
              {bi('छोडौँ', 'Skip')}
            </button>
            <button type="button" disabled={!friendsOk(a.friends)} onClick={next}
              className="flex min-h-16 flex-1 items-center justify-center gap-2 rounded-xl border-b-4 border-primary-hover bg-primary text-child-label font-bold text-on-primary active:translate-y-1 disabled:border-ink-3 disabled:bg-ink-4">
              {bi("अगाडि", "Next")} <ArrowRight size={26} />
            </button>
          </div>
        </>
      )}

      {tiles && (
        <div role="radiogroup" className={`grid gap-3 ${tiles.length > 4 ? 'grid-cols-2 sm:grid-cols-3' : tiles.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'}`}>
          {tiles.map((t) => {
            const on = chosen === t.id
            return (
              <button key={t.id} type="button" role="radio" aria-checked={on} onClick={() => pick(t.id)}
                className={`relative flex min-h-tap-core flex-col items-center justify-center gap-2 rounded-2xl border-2 border-b-4 p-3 text-center transition-colors duration-150 active:translate-y-1 ${
                  on ? 'border-primary bg-primary-soft' : 'border-line-strong bg-card hover:bg-paper-sunken'}`}>
                {on && <Check size={22} className="absolute right-2 top-2 text-primary" />}
                {t.pic && (
                  <img src={t.pic} alt="" className="size-20 rounded-xl object-cover"
                    onError={(e) => (e.currentTarget.style.visibility = 'hidden')} /> // picture not drawn yet: the words still say it
                )}
                {t.icon && <span className="flex size-20 items-center justify-center text-ink-2">{t.icon}</span>}
                <span className="font-story-ne text-child-label font-bold">{t.ne}</span>
                <span className="text-small text-ink-3">{t.en}</span>
              </button>
            )
          })}
        </div>
      )}
      {tiles && chosen && (
        <div className="mt-4 flex justify-end">
          <button type="button" onClick={next} className="flex min-h-tap-core items-center gap-2 rounded-xl px-4 text-child-label font-semibold text-primary">
            {bi("अगाडि", "Next")} <ArrowRight size={24} />
          </button>
        </div>
      )}

      {step.key === 'done' && (
        <>
          {a.avatar && (
            <img src={AVATARS.find((x) => x.id === a.avatar)?.pic} alt="" className="mx-auto mb-4 block size-28 rounded-full border-4 border-primary bg-paper-sunken object-cover" />
          )}
          <ul className="m-0 mb-6 grid list-none grid-cols-2 gap-2 p-0 text-small text-ink-2 sm:grid-cols-3">
            {[
              ['नाम', `${a.nameNe} · ${a.nameEn}`],
              ['जनावर', ANIMALS.find((x) => x.id === a.animal)?.ne],
              ['खाना', FOODS.find((x) => x.id === a.food)?.ne],
              ['मन पर्ने काम', ACTIVITIES.find((x) => x.id === a.activity)?.ne],
              ['साथी', cleanFriends(a.friends).map((f) => f.name_ne || f.name_en).join(', ')],
              ['भाषा', LANGS.find((x) => x.id === a.languages)?.ne],
              ['लक्ष्य', GOALS.find((x) => x.id === a.goal)?.ne],
            ].filter(([, v]) => v).map(([k, v]) => (
              <li key={k} className="rounded-lg border border-line bg-card px-3 py-2">
                <span className="text-ink-3">{k}: </span><span className="font-story-ne text-ink">{v}</span>
              </li>
            ))}
          </ul>
          {error && <p className="mb-4 text-body text-omitted">{error}</p>}
          <button type="button" disabled={saving || !nameOk} onClick={finish}
            className="flex min-h-16 w-full items-center justify-center gap-2 rounded-xl border-b-4 border-primary-hover bg-primary text-child-label font-bold text-on-primary active:translate-y-1 disabled:bg-ink-4">
            {saving ? '…' : bi('अक्षर खेल सुरु गरौँ', 'Start the letter game')} <ArrowRight size={26} />
          </button>
        </>
      )}
    </main>
  )
}
