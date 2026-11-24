import { Check, Plus, X } from 'lucide-react'
import type { Friend } from '../profileChoices'
import { bi } from '../ui'

// Up to 3 best friends (DESIGN.md §6.18): first name in Nepali, English or both, and an optional
// boy/girl (Nepali verbs agree with it). A friend is only in stories of a script given. Names
// reach the model prompt, so the same rules as the child's own name (checked again on the server).

export const MAX_FRIENDS = 3
const NE = /^[ऀ-ॿ ]+$/
const EN = /^[A-Za-z][A-Za-z ]*$/

type Row = { name_ne: string; name_en: string; gender: NonNullable<Friend['gender']> }

const neOk = (v: string) => !v.trim() || NE.test(v.trim())
const enOk = (v: string) => !v.trim() || EN.test(v.trim())
const empty = (f: Friend) => !(f.name_ne ?? '').trim() && !(f.name_en ?? '').trim()

/** Every row either empty (dropped on save) or a valid name in at least one script. */
export const friendsOk = (fs: Friend[]) => fs.every((f) => neOk(f.name_ne ?? '') && enOk(f.name_en ?? ''))
/** What is sent: trimmed, empty rows dropped. */
export const cleanFriends = (fs: Friend[]): Friend[] =>
  fs.filter((f) => !empty(f)).map((f) => ({
    name_ne: (f.name_ne ?? '').trim(), name_en: (f.name_en ?? '').trim(), gender: f.gender ?? 'unspecified',
  }))

const GENDER: { id: 'boy' | 'girl'; ne: string; en: string }[] = [
  { id: 'boy', ne: 'केटा', en: 'Boy' },
  { id: 'girl', ne: 'केटी', en: 'Girl' },
]

export function FriendsInput({ value, onChange, size = 'child' }: {
  value: Friend[]
  onChange: (next: Friend[]) => void
  size?: 'child' | 'adult' // child: onboarding (big targets); adult: For grown-ups
}) {
  const rows: Row[] = value.map((f) => ({ name_ne: f.name_ne ?? '', name_en: f.name_en ?? '', gender: f.gender ?? 'unspecified' }))
  const set = (i: number, patch: Partial<Row>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const big = size === 'child'
  const input = `w-full rounded-sm border-2 bg-card px-3 focus-visible:border-primary ${big ? 'min-h-14 text-child-label' : 'min-h-10 text-body'}`
  const chip = (on: boolean) =>
    `flex items-center gap-1 rounded-md border px-3 ${big ? 'min-h-tap-core text-body' : 'min-h-10 text-body'} ${
      on ? 'border-primary bg-primary-soft text-primary' : 'border-line-strong text-ink-2 hover:bg-paper-sunken'}`

  return (
    <div className="grid gap-3">
      {rows.map((r, i) => {
        const badNe = !neOk(r.name_ne)
        const badEn = !enOk(r.name_en)
        return (
          <fieldset key={i} className="m-0 grid gap-2 rounded-md border border-line bg-card p-3">
            <legend className="px-1 text-small text-ink-3">{bi(`साथी ${i + 1}`, `Friend ${i + 1}`)}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-small text-ink-2">नाम (नेपालीमा)</span>
                <input className={`${input} font-story-ne ${badNe ? 'border-omitted' : 'border-line-strong'}`} lang="ne" maxLength={20}
                  value={r.name_ne} placeholder="रीता" aria-invalid={badNe} onChange={(e) => set(i, { name_ne: e.target.value })} />
              </label>
              <label className="block">
                <span className="mb-1 block text-small text-ink-2">Name (English)</span>
                <input className={`${input} font-story-en ${badEn ? 'border-omitted' : 'border-line-strong'}`} maxLength={20}
                  value={r.name_en} placeholder="Rita" aria-invalid={badEn} onChange={(e) => set(i, { name_en: e.target.value })} />
              </label>
            </div>
            {(badNe || badEn) && (
              <p className="m-0 flex items-center gap-1 text-small text-omitted">
                <X size={16} /> {badNe ? 'Nepali box: Devanagari letters only.' : 'English box: letters A–Z only.'}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {GENDER.map((g) => {
                const on = r.gender === g.id
                return (
                  <button key={g.id} type="button" aria-pressed={on} className={chip(on)}
                    onClick={() => set(i, { gender: on ? 'unspecified' : g.id })}>
                    {on && <Check size={16} />} <span className="font-story-ne">{g.ne}</span> · {g.en}
                  </button>
                )
              })}
              <button type="button" onClick={() => onChange(rows.filter((_, j) => j !== i))}
                className={`ml-auto flex items-center gap-1 rounded-md px-3 text-ink-2 hover:bg-paper-sunken ${big ? 'min-h-tap-core' : 'min-h-10'} text-body`}>
                <X size={18} /> {bi('हटाउनुहोस्', 'Remove')}
              </button>
            </div>
          </fieldset>
        )
      })}
      {rows.length < MAX_FRIENDS && (
        <button type="button" onClick={() => onChange([...rows, { name_ne: '', name_en: '', gender: 'unspecified' }])}
          className={`flex items-center justify-center gap-2 rounded-md border-2 border-dashed border-line-strong text-ink-2 hover:bg-paper-sunken ${
            big ? 'min-h-tap-core text-child-label' : 'min-h-10 text-body'}`}>
          <Plus size={big ? 24 : 18} /> {bi('साथी थप्नुहोस्', 'Add a friend')}
        </button>
      )}
    </div>
  )
}
