import { Check, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { components } from '../api-types'
import { api } from '../api'
import { bi } from '../ui'

type Controls = components['schemas']['ControlsIn']
type ThemeOption = components['schemas']['ThemeOptionOut']

// Parent content controls: which activities are offered, story pictures, themes to avoid.
// On/off is shown by a check mark and the word "On"/"Off", never by colour alone (§2).

const SWITCHES: { key: 'maths' | 'teach' | 'pictures'; ne: string; en: string; hint: { ne: string; en: string } }[] = [
  { key: 'maths', ne: 'गणित', en: 'Maths', hint: { ne: 'बच्चाको कार्डमा शाब्दिक हिसाब।', en: 'Word problems on the learner card.' } },
  { key: 'teach', ne: 'बिरालोलाई सिकाउने', en: 'Teach the cat', hint: { ne: 'बिरालोको पढाइ र गणितका गल्ती समात्ने।', en: "Catching the cat's reading and maths mistakes." } },
  { key: 'pictures', ne: 'कथाका चित्र', en: 'Story pictures', hint: { ne: 'बन्द: कथाका लागि AI चित्र बनाइँदैन (गणितमा गन्ने चित्र रहन्छन्)।', en: 'Off: no AI picture is made for stories (maths counting pictures stay).' } },
]

const chip = (on: boolean) =>
  `flex min-h-10 items-center gap-2 rounded-md border px-3 text-body ${on ? 'border-primary bg-primary-soft text-primary' : 'border-line-strong text-ink-2 hover:bg-paper-sunken'}`

export function ContentControls({ learnerId, initial }: { learnerId: string; initial: Record<string, unknown> }) {
  const [c, setC] = useState<Controls>({
    maths: initial.maths !== false,
    teach: initial.teach !== false,
    pictures: initial.pictures !== false,
    avoid_themes: (initial.avoid_themes as string[]) ?? [],
  })
  const [themes, setThemes] = useState<ThemeOption[]>([])

  useEffect(() => {
    api.themes().then(setThemes).catch(() => {})
  }, [])

  const save = (next: Controls) => {
    setC(next)
    api.setControls(learnerId, next).catch(() => setC(c)) // undo on failure
  }
  const avoid = c.avoid_themes ?? []

  return (
    <section className="mb-8 rounded-md border border-line bg-card p-4">
      <h2 className="m-0 mb-1 flex items-center gap-2 text-h2 font-semibold"><ShieldCheck size={20} /> {bi("सामग्री", "Content")}</h2>
      <p className="m-0 mb-3 text-small text-ink-3">
        {bi('हरेक कथा बच्चाका लागि सुरक्षित छ भनी पहिल्यै जाँचिन्छ। यिनले के देखाउने भनेर छान्छन्।', 'Every story is already checked for child safety. These choose what is offered.')}
      </p>
      <div className="mb-4 grid gap-2 md:grid-cols-3">
        {SWITCHES.map((sw) => {
          const on = c[sw.key] !== false
          return (
            <button key={sw.key} type="button" aria-pressed={on} onClick={() => save({ ...c, [sw.key]: !on })}
              className={`flex flex-col items-start rounded-lg border-2 p-3 text-left ${on ? 'border-primary bg-primary-soft' : 'border-line bg-card'}`}>
              <span className="flex items-center gap-2 font-semibold">
                {on ? <Check size={18} className="text-primary" /> : <span className="inline-block size-[18px] rounded-sm border-2 border-line-strong" />}
                {bi(sw.ne, sw.en)}: {on ? bi('खुला', 'On') : bi('बन्द', 'Off')}
              </span>
              <span className="text-small text-ink-3">{bi(sw.hint.ne, sw.hint.en)}</span>
            </button>
          )
        })}
      </div>
      <h3 className="m-0 mb-2 text-h3 font-semibold">{bi("यी विषयमा कथा नबनाउने", "Themes to avoid")}</h3>
      <div className="flex flex-wrap gap-2">
        {themes.map((t) => {
          const off = avoid.includes(t.theme)
          return (
            <button key={t.theme} type="button" aria-pressed={off}
              onClick={() => save({ ...c, avoid_themes: off ? avoid.filter((x) => x !== t.theme) : [...avoid, t.theme] })}
              className={chip(off)}>
              {off && <Check size={16} />}
              {bi(t.label_ne, t.label_en)}
            </button>
          )
        })}
      </div>
      <p className="m-0 mt-2 text-small text-ink-3">
        {bi('चिनो लगाइएका विषयमा कथा कहिल्यै लेखिँदैन। मन पर्ने जनावर र खानाका कथा रहन्छन्।', 'Ticked themes are never written or offered. Favourite-animal and food stories stay.')}
      </p>
    </section>
  )
}
