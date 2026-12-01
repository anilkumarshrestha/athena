import { Check, UserRound, X } from 'lucide-react'
import { useState } from 'react'
import type { components } from '../api-types'
import { api, type Learner } from '../api'
import {
  ACTIVITIES, AGES, ANIMALS, FOODS, GENDERS, LANGS, SETTINGS, type Friend, type Tile,
} from '../profileChoices'
import { bi, nameIn, uiLang } from '../ui'
import { FriendsInput, cleanFriends, friendsOk } from './FriendsInput'

type ProfileIn = components['schemas']['ProfileIn']
type ChoiceKey = 'gender' | 'age' | 'languages' | 'favorite_animal' | 'favorite_food' | 'activity' | 'setting'

// The onboarding answers, changed by the grown-up for this child (DESIGN.md §6.18). Fixed choices
// save on tap (like ContentControls); names and friends save with a button. A chosen chip has a
// check mark, never colour alone (§2).

const ROWS: { key: ChoiceKey; ne: string; en: string; tiles: Tile<string>[]; hint?: { ne: string; en: string } }[] = [
  { key: 'gender', ne: 'छोरा/छोरी', en: 'Boy or girl', tiles: GENDERS, hint: { ne: 'नेपाली क्रियापद यसअनुसार मिल्छ।', en: 'Nepali verbs agree with it.' } },
  { key: 'age', ne: 'उमेर', en: 'Age', tiles: AGES },
  { key: 'languages', ne: 'भाषा', en: 'Learning to read', tiles: LANGS },
  { key: 'favorite_animal', ne: 'मन पर्ने जनावर (पढ्ने साथी)', en: 'Favourite animal (reading buddy)', tiles: ANIMALS },
  { key: 'favorite_food', ne: 'मन पर्ने खाना', en: 'Favourite food', tiles: FOODS },
  { key: 'activity', ne: 'मन पर्ने काम', en: 'Loves doing', tiles: ACTIVITIES },
  { key: 'setting', ne: 'बस्ने ठाउँ', en: 'Lives in', tiles: SETTINGS, hint: { ne: 'सामान्य ठाउँ मात्र, ठ्याक्कै ठेगाना कहिल्यै होइन।', en: 'A general setting, never an exact place.' } },
]

const chip = (on: boolean) =>
  `flex min-h-10 items-center gap-1 rounded-md border px-3 text-body ${on ? 'border-primary bg-primary-soft text-primary' : 'border-line-strong text-ink-2 hover:bg-paper-sunken'}`

const toFriends = (l: Learner): Friend[] =>
  ((l.friends ?? []) as Record<string, string>[]).map((f) => ({
    name_ne: f.ne ?? '', name_en: f.en ?? '', gender: (f.gender as Friend['gender']) ?? 'unspecified',
  }))

export function ProfileSettings({ learner, onSaved }: { learner: Learner; onSaved: (l: Learner) => void }) {
  const [profile, setProfile] = useState<Record<string, string>>(learner.profile)
  const [nameNe, setNameNe] = useState(learner.name.ne ?? '')
  const [nameEn, setNameEn] = useState(learner.name.en ?? '')
  const [friends, setFriends] = useState<Friend[]>(toFriends(learner))
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')

  const pick = (key: ChoiceKey, id: string) => {
    const before = profile
    setProfile({ ...profile, [key]: id })
    api.setProfile(learner.id, { [key]: id } as ProfileIn).then(onSaved).catch(() => setProfile(before)) // undo on failure
  }

  const nameOk = /^[A-Za-z][A-Za-z ]*$/.test(nameEn.trim()) && /^[ऀ-ॿ ]+$/.test(nameNe.trim())
  const save = () => {
    setStatus('saving')
    api.setProfile(learner.id, { name_ne: nameNe.trim(), name_en: nameEn.trim(), friends: cleanFriends(friends) })
      .then((l) => { onSaved(l); setFriends(toFriends(l)); setStatus('saved') })
      .catch(() => setStatus('failed'))
  }
  const ne = uiLang() === 'ne'
  const input = 'min-h-10 w-full rounded-sm border-2 border-line-strong bg-card px-3 text-body focus-visible:border-primary'

  return (
    <section className="mb-8 rounded-md border border-line bg-card p-4">
      <h2 className="m-0 mb-1 flex items-center gap-2 text-h2 font-semibold">
        <UserRound size={20} /> {bi(`${nameIn(learner.name)}को बारेमा`, `About ${nameIn(learner.name)}`)}
      </h2>
      <p className="m-0 mb-4 text-small text-ink-3">
        {bi('कथाहरू यसैबाट बन्छन्। फेरबदल अर्को कथादेखि लागू हुन्छ।', 'What stories are made from. Changes apply from the next story.')}
      </p>

      <div className="mb-4 grid gap-3">
        {ROWS.map((r) => (
          <div key={r.key}>
            <h3 className="m-0 mb-1 text-h3 font-semibold">
              {bi(r.ne, r.en)}
            </h3>
            {r.hint && <p className="m-0 mb-1 text-small text-ink-3">{bi(r.hint.ne, r.hint.en)}</p>}
            <div role="radiogroup" aria-label={bi(r.ne, r.en)} className="flex flex-wrap gap-2">
              {r.tiles.map((t) => {
                const on = profile[r.key] === t.id
                return (
                  <button key={t.id} type="button" role="radio" aria-checked={on} onClick={() => pick(r.key, t.id)} className={chip(on)}>
                    {on && <Check size={16} />} <span className={ne ? 'font-story-ne' : ''}>{bi(t.ne, t.en)}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      <h3 className="m-0 mb-2 text-h3 font-semibold">{bi('नाम', 'Name')}</h3>
      <div className="mb-4 grid gap-2 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-small text-ink-2">{bi('नाम (नेपालीमा)', 'Name (Nepali)')}</span>
          <input className={`${input} font-story-ne`} lang="ne" maxLength={20} value={nameNe} onChange={(e) => { setNameNe(e.target.value); setStatus('idle') }} />
        </label>
        <label className="block">
          <span className="mb-1 block text-small text-ink-2">{bi('नाम (अङ्ग्रेजीमा)', 'Name (English)')}</span>
          <input className={`${input} font-story-en`} maxLength={20} value={nameEn} onChange={(e) => { setNameEn(e.target.value); setStatus('idle') }} />
        </label>
      </div>

      <h3 className="m-0 mb-1 text-h3 font-semibold">{bi('मिल्ने साथी', 'Best friends')}</h3>
      <p className="m-0 mb-2 text-small text-ink-3">
        {bi(
          'बढीमा ३ जना, पहिलो नाम मात्र। तपाईंले दिएको लिपिमा (नेपाली, अङ्ग्रेजी वा दुवै) साथी केही कथामा आउँछ।',
          'Up to 3, first names only. A friend is in some stories, in the script you give (Nepali, English or both).',
        )}
      </p>
      <FriendsInput size="adult" value={friends} onChange={(f) => { setFriends(f); setStatus('idle') }} />

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" disabled={!nameOk || !friendsOk(friends) || status === 'saving'} onClick={save}
          className="min-h-10 rounded-md bg-primary px-4 text-body font-semibold text-on-primary hover:bg-primary-hover disabled:bg-ink-4">
          {status === 'saving' ? '…' : bi('राख्नुहोस्', 'Save')}
        </button>
        {status === 'saved' && <span className="flex items-center gap-1 text-small text-ink-2"><Check size={16} /> {bi('राखियो', 'Saved')}</span>}
        {status === 'failed' && <span className="flex items-center gap-1 text-small text-omitted"><X size={16} /> {bi('राख्न सकिएन', 'Could not save')}</span>}
        {!nameOk && <span className="text-small text-ink-3">{bi('नाम: नेपाली देवनागरीमा, अङ्ग्रेजी A–Z अक्षरमा।', 'Name: Nepali in Devanagari, English in letters A–Z.')}</span>}
      </div>
    </section>
  )
}
