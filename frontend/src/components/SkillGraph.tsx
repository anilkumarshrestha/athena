import { ArrowRight, Check, CircleDashed, Lock, Play } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { components } from '../api-types'
import { api, type Language } from '../api'
import { unitGlyph } from '../units'
import { DotLoader } from './DotLoader'
import { bi } from '../ui'

type Graph = components['schemas']['SkillGraphOut']
type Need = { unit: string; known: boolean }
type Row = { unit: string; needs: Need[] }
type MathsSkill = { id: string; label_en: string; label_ne: string; status: string; problems: number; first_try: number | null }

// Teacher view of the skill graph (athena/skills.py): what is introduced next, what waits
// on a prerequisite, and the maths chain. Status is always an icon + a word, not colour alone.

const STATUS: Record<string, { icon: typeof Check; ne: string; en: string; cls: string }> = {
  mastered: { icon: Check, ne: 'सिकिसक्यो', en: 'mastered', cls: 'border-correct text-correct' },
  learning: { icon: Play, ne: 'सिक्दै', en: 'learning', cls: 'border-substituted text-substituted' },
  ready: { icon: CircleDashed, ne: 'तयार', en: 'ready', cls: 'border-line-strong text-ink-2' },
  locked: { icon: Lock, ne: 'बन्द', en: 'locked', cls: 'border-line text-ink-4' },
}

const need = (n: Need) => (n.unit === 'any consonant' ? bi('कुनै व्यञ्जन', 'a consonant') : unitGlyph(n.unit))

export function SkillGraph({ learnerId, lang }: { learnerId: string; lang: Language }) {
  const [g, setG] = useState<Graph | null>(null)

  useEffect(() => {
    setG(null)
    api.skills(learnerId, lang).then(setG).catch(() => {})
  }, [learnerId, lang])

  if (!g) return <DotLoader />
  const story = lang === 'ne' ? 'font-story-ne' : 'font-story-en'
  const row = (r: Row) => (
    <li key={r.unit} className="flex flex-wrap items-center gap-2">
      <span className={`${story} min-w-10 rounded-md border-2 border-line bg-card px-2 text-center text-child-label`}>{unitGlyph(r.unit)}</span>
      {r.needs.length > 0 && <span className="text-small text-ink-3">{bi('चाहिन्छ', 'needs')}</span>}
      {r.needs.map((n) => (
        <span key={n.unit} className={`inline-flex items-center gap-1 text-small ${n.known ? 'text-correct' : 'text-ink-2'}`}>
          {n.known ? <Check size={14} /> : <CircleDashed size={14} />}
          <span className={story}>{need(n)}</span>
          <span className="text-ink-3">{n.known ? bi('आउँछ', 'known') : bi('अझै छैन', 'not yet')}</span>
        </span>
      ))}
    </li>
  )

  return (
    <section>
      <h2 className="mb-1 text-h2 font-semibold">{bi("सीपको नक्सा", "Skill graph")}</h2>
      <p className="m-0 mb-4 text-small text-ink-3">
        {bi(
          'कुनै एकाइ त्यसको आधार आएपछि मात्र सिकाइन्छ: संयुक्त अक्षरलाई दुवै अक्षर, दीर्घ मात्रालाई ह्रस्व मात्रा, महाप्राण अक्षरलाई अल्पप्राण जोडी, र sh जस्तो अङ्ग्रेजी ध्वनिलाई त्यसका अक्षर।',
          'A unit is introduced only when what it builds on is known: a conjunct needs both its letters, a long vowel sign its short one, a breathy letter its plain partner, an English sound like sh its letters.',
        )}
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-md border border-line bg-card p-4">
          <h3 className="m-0 mb-2 text-h3 font-semibold">{bi('अब सिकाउने', 'Next to introduce')}</h3>
          <ul className="m-0 grid list-none gap-2 p-0">{(g.next as Row[]).map(row)}</ul>
          {g.next.length === 0 && <p className="m-0 text-small text-ink-3">{bi('अहिले केही नयाँ छैन।', 'Nothing new right now.')}</p>}
        </div>
        <div className="rounded-md border border-line bg-card p-4">
          <h3 className="m-0 mb-2 text-h3 font-semibold">{bi('आधार पर्खँदै', 'Waiting for a prerequisite')}</h3>
          <ul className="m-0 grid list-none gap-2 p-0">{(g.waiting as Row[]).slice(0, 8).map(row)}</ul>
          {g.waiting.length === 0 && <p className="m-0 text-small text-ink-3">{bi('छैन।', 'None.')}</p>}
        </div>
      </div>

      <h3 className="mb-2 mt-6 text-h3 font-semibold">{bi("गणितको क्रम", "Maths path")}</h3>
      <ol className="m-0 flex list-none flex-wrap items-center gap-2 p-0">
        {(g.maths as MathsSkill[]).map((m, i) => {
          const st = STATUS[m.status] ?? STATUS.locked
          const Icon = st.icon
          return (
            <li key={m.id} className="flex items-center gap-2">
              {i > 0 && <ArrowRight size={16} className="text-ink-3" />}
              <span className={`flex flex-col rounded-md border-2 bg-card px-3 py-2 ${st.cls}`}>
                <span className="flex items-center gap-1 text-small font-semibold"><Icon size={14} /> {bi(st.ne, st.en)}</span>
                <span className="text-small text-ink">{bi(m.label_ne, m.label_en)}</span>
                {m.problems > 0 && (
                  <span className="font-mono text-caption tabular-nums text-ink-3">
                    {bi(`${m.problems} गरियो`, `${m.problems} done`)}
                    {m.first_try != null ? ` · ${Math.round(m.first_try * 100)}% ${bi('पहिलो पटकमै', 'first try')}` : ''}
                  </span>
                )}
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
