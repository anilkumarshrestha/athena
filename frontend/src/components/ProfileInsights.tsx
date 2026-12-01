import { useEffect, useState } from 'react'
import type { components } from '../api-types'
import { api, type Language } from '../api'
import { unitGlyph } from '../units'
import { DotLoader } from './DotLoader'
import { bi, uiLang } from '../ui'

type Insights = components['schemas']['InsightsOut']

// Learner profile for parents: a short note (model phrases facts computed in code),
// strengths and gaps by skill group, mistake patterns, pace. Status is text + bar, not colour alone.

const STATUS = {
  strong: { ne: 'बलियो', en: 'strong', bar: 'bg-correct' },
  learning: { ne: 'सिक्दै', en: 'learning', bar: 'bg-substituted' },
  not_started: { ne: 'सुरु भएको छैन', en: 'not started', bar: 'bg-line-strong' },
} as const

const HELPS: Record<string, { ne: string; en: string }> = {
  hear: { ne: 'शब्द सुन्दा', en: 'hearing the word' },
  parts: { ne: 'टुक्रा हेर्दा', en: 'seeing its parts' },
  picture: { ne: 'चित्र हेर्दा', en: 'seeing a picture' },
  anchor: { ne: 'अक्षरलाई चिनेको शब्दसँग जोड्दा', en: 'linking the letter to a known word' },
}

const KIND: Record<string, { ne: string; en: string }> = {
  aspiration: { ne: 'महाप्राण अक्षर (घ/ग)', en: 'breathy letters (घ/ग)' },
  retroflex_dental: { ne: 'ट/त वर्ग', en: 'ट/त rows' },
  vowel_sign: { ne: 'ा को मात्रा', en: 'the ा sign' },
  b_d: { ne: 'b/d', en: 'b/d' },
  short_vowel: { ne: 'छोटा स्वर', en: 'short vowels' },
  digraph: { ne: 'sh/ch/th', en: 'sh/ch/th' },
}

const TREND = {
  up: { ne: '↑ सुध्रँदै', en: '↑ improving' },
  down: { ne: '↓ हालै सुस्त', en: '↓ slower lately' },
  flat: { ne: '→ स्थिर', en: '→ steady' },
  unknown: { ne: '— अझै पर्याप्त पढाइ भएको छैन', en: '— not enough readings yet' },
} as const

export function ProfileInsights({ learnerId, lang }: { learnerId: string; lang: Language }) {
  const [ins, setIns] = useState<Insights | null>(null)
  const [note, setNote] = useState<{ ne: string; en: string } | null>(null)

  useEffect(() => {
    setIns(null)
    setNote(null)
    api.insights(learnerId, lang).then(setIns).catch(() => {})
    api.summary(learnerId, lang).then(setNote).catch(() => {})
  }, [learnerId, lang])

  if (!ins) return <div className="mb-8"><DotLoader /></div>
  const p = ins.pace
  const ui = uiLang() === 'ne' ? 'font-story-ne' : '' // the grown-up's text, in the interface language

  return (
    <section className="mb-8">
      <h2 className="mb-3 text-h2 font-semibold">{bi("प्रोफाइल", "Profile")}</h2>

      <div className="mb-4 rounded-md border border-line bg-card p-4">
        {note === null ? (
          <div className="flex items-center gap-3 text-small text-ink-3"><DotLoader /> {bi('छोटो टिप्पणी लेख्दै…', 'writing a short note…')}</div>
        ) : note.ne || note.en ? (
          <p className={`m-0 text-body ${ui}`}>{bi(note.ne || note.en, note.en || note.ne)}</p>
        ) : (
          <p className="m-0 text-small text-ink-3">{bi('टिप्पणी उपलब्ध छैन; तलको विवरण पूरा छ।', 'Note unavailable; the details below are complete.')}</p>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-md border border-line bg-card p-4">
          <h3 className="m-0 mb-3 text-h3 font-semibold">{bi("बलियो र कमजोर पक्ष", "Strengths and gaps")}</h3>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {ins.groups.map((g) => (
              <li key={g.name} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3">
                <span className="font-story-ne text-small">{g.name}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-paper-sunken" aria-hidden>
                  <span className={`block h-full ${STATUS[g.status as keyof typeof STATUS].bar}`} style={{ width: `${(100 * g.mastered) / g.total}%` }} />
                </span>
                <span className="font-mono text-caption tabular-nums text-ink-2">
                  {g.mastered}/{g.total} · {bi(STATUS[g.status as keyof typeof STATUS].ne, STATUS[g.status as keyof typeof STATUS].en)}
                  {g.practicing.length > 0 && ` · ${bi('अहिले', 'now')}: ${g.practicing.map(unitGlyph).join(' ')}`}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-4">
          <div className="rounded-md border border-line bg-card p-4">
            <h3 className="m-0 mb-2 text-h3 font-semibold">{bi("गल्तीका ढाँचा", "Mistake patterns")}</h3>
            {ins.patterns.length === 0 ? (
              <p className="m-0 text-small text-ink-3">
                {bi('अझै दोहोरिएको ढाँचा छैन। एकै किसिमको गल्ती दुई पटक भएपछि ढाँचा देखिन्छ।', 'No repeated pattern yet. Patterns appear after the same kind of mistake happens twice.')}
              </p>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {ins.patterns.map((x) => (
                  <li key={x.kind} className="text-small">
                    <span className={`font-semibold ${ui}`}>{bi(x.label_ne, x.label_en)}</span> <span className="text-ink-3">· {x.count}×</span>
                    {x.kind !== 'skipped_words' && (
                      <div className="font-mono text-caption text-ink-3">
                        {x.examples.map(([a, b]) => `${a}→${b}`).join('  ')}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-md border border-line bg-card p-4">
            <h3 className="m-0 mb-2 text-h3 font-semibold">{bi("गति (१४ दिन)", "Pace (14 days)")}</h3>
            <p className="m-0 font-mono text-small tabular-nums">
              {bi(`${p.sessions_14d} पटक पढाइ · ${p.mastered_14d} अक्षर सिकेको`, `${p.sessions_14d} sessions · ${p.mastered_14d} letters mastered`)}
              {p.wcpm_first != null && ` · ${p.wcpm_first} → ${p.wcpm_last} ${bi('शब्द/मिनेट', 'words/min')}`}
            </p>
            <p className="m-0 text-small text-ink-2">{bi(TREND[p.trend as keyof typeof TREND].ne, TREND[p.trend as keyof typeof TREND].en)}</p>
            {ins.teach_cat && (
              <p className="m-0 mt-2 text-small">
                <span className="font-semibold">{bi('बिरालोलाई सिकाउने', 'Teach the cat')}: </span>
                {bi(
                  `बिरालोका ${String(ins.teach_cat.mistakes)} पढाइ गल्तीमध्ये ${String(ins.teach_cat.caught)} समात्यो`,
                  `caught ${String(ins.teach_cat.caught)} of the cat's ${String(ins.teach_cat.mistakes)} reading mistakes`,
                )}
                {Object.keys(ins.teach_cat.missed_kinds as object).length > 0 &&
                  ` · ${bi('छुटेका', 'let through')}: ${Object.keys(ins.teach_cat.missed_kinds as object).map((k) => (KIND[k] ? bi(KIND[k].ne, KIND[k].en) : k)).join(', ')}`}
              </p>
            )}
            {ins.helps_most && (
              <p className="m-0 mt-2 text-small">
                <span className="font-semibold">{bi('सबैभन्दा बढी सघाउने', 'Helps most')}: </span>
                {HELPS[String(ins.helps_most.style)] ? bi(HELPS[String(ins.helps_most.style)].ne, HELPS[String(ins.helps_most.style)].en) : String(ins.helps_most.style)}
                <span className="font-mono tabular-nums text-ink-3">
                  {' '}({bi(
                    `त्यसपछि ${String(ins.helps_most.tries)} मध्ये ${String(ins.helps_most.worked)} शब्द ठीक पढियो`,
                    `${String(ins.helps_most.worked)} of ${String(ins.helps_most.tries)} words read right after it`,
                  )})
                </span>
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
