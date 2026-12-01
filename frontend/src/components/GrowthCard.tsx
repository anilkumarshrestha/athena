import { CalendarCheck, CalendarPlus, Clock, Download, MessageCircle, TrendingUp } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api, type Growth, type Language, type Learner } from '../api'
import { addPlanToGoogle, preloadGoogle } from '../googleCalendar'
import { bi, uiLang } from '../ui'
import { WeekDays, weekDays } from './WeekDays'

// DESIGN.md §6.16 (UX_AUDIT P1, §8.3): what a parent sees first. Has my child grown, against the
// plan we made, and one thing to do with them today. Adult surface: radius-md, 1px borders, numbers
// in mono with tabular figures; one series in the line (DESIGN §2 dataviz).

const fmtDate = (s: number | null) => (s ? new Date(s * 1000).toLocaleDateString(uiLang() === 'ne' ? 'ne-NP' : undefined, { day: 'numeric', month: 'short' }) : '')

function Delta({ label, from, to, unit = '' }: { label: string; from: number | string; to: number | string; unit?: string }) {
  const up = typeof from === 'number' && typeof to === 'number' ? Math.round((to - from) * 10) / 10 : 0
  return (
    <div className="rounded-md border border-line bg-card p-3">
      <div className="text-caption text-ink-3">{label}</div>
      <div className="font-mono text-stat font-medium tabular-nums">
        {from}{unit} <span className="text-ink-3">→</span> {to}{unit}
      </div>
      {up !== 0 && <div className="text-small text-ink-2 tabular-nums">{up > 0 ? `+${up}` : up}{unit}</div>}
    </div>
  )
}

/** The level over time: one line, one point per day read. */
function LevelLine({ g }: { g: Growth }) {
  const pts = g.timeline
  if (pts.length < 2) return null
  const W = 100, H = 40
  const x = (i: number) => (i / (pts.length - 1)) * W
  const y = (lvl: number) => H - ((lvl - 1) / 9) * H
  return (
    <figure className="m-0 mt-3">
      <svg viewBox={`-2 -2 ${W + 4} ${H + 4}`} preserveAspectRatio="none" className="h-16 w-full" role="img"
        aria-label={bi(`${pts.length} दिनमा पढाइ तह ${pts[0].level} बाट ${pts[pts.length - 1].level}`, `Reading level from ${pts[0].level} to ${pts[pts.length - 1].level} over ${pts.length} days`)}>
        <polyline points={pts.map((p, i) => `${x(i)},${y(p.level)}`).join(' ')} fill="none" className="stroke-primary" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        {pts.map((p, i) => <circle key={p.day} cx={x(i)} cy={y(p.level)} r={1.6} className="fill-primary" />)}
      </svg>
      <figcaption className="flex justify-between text-caption text-ink-3 tabular-nums">
        <span>{pts[0].day}</span><span>{bi('पढाइ तह, दिनदिनै', 'Reading level, day by day')}</span><span>{pts[pts.length - 1].day}</span>
      </figcaption>
    </figure>
  )
}

export function GrowthCard({ learnerId, lang }: { learnerId: string; lang: Language }) {
  const [g, setG] = useState<Growth | null>(null)
  useEffect(() => {
    api.growth(learnerId, lang).then(setG).catch(() => setG(null))
  }, [learnerId, lang])
  if (!g) return null
  const what = lang === 'ne' ? bi('अक्षर', 'letters') : bi('ध्वनि', 'sounds')
  const speed = g.speed_now ?? 0
  return (
    <section className="mb-6 rounded-md border border-line bg-card p-4">
      <h2 className="m-0 mb-1 flex items-center gap-2 text-h2 font-semibold"><TrendingUp size={20} /> {bi('कति बढ्यो', 'Growth')}</h2>
      {g.readings === 0 ? (
        <p className="m-0 text-body text-ink-3">{bi('पहिलो पढाइपछि यहाँ देखिन्छ।', 'Shows here after the first readings.')}</p>
      ) : (
        <>
          <p className="m-0 mb-3 text-small text-ink-3">
            {bi(`अक्षर खेलदेखि (${fmtDate(g.since)}) अहिलेसम्म, ${g.readings} पटक पढेर`, `Since the letter game (${fmtDate(g.since)}), over ${g.readings} readings`)}
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            <Delta label={`${what} ${bi('आउने', 'known')} (/${g.total})`} from={g.start.mastered} to={g.now.mastered} />
            <Delta label={bi('पढाइ तह', 'Reading level')} from={g.start.level} to={g.now.level} />
            {g.speed_start != null && <Delta label={bi('मिनेटमा शब्द', 'Words a minute')} from={g.speed_start} to={g.speed_now ?? 0} />}
          </div>
          {g.asked > 0 && (
            <p className="m-0 mt-3 text-small text-ink-2 tabular-nums">
              {bi(
                `कथा बुझ्यो: ${g.asked} प्रश्नमध्ये ${g.understood} पहिलो पटकमै ठीक`,
                `Understood the stories: ${g.understood} of ${g.asked} questions right first time`,
              )}
            </p>
          )}
          <LevelLine g={g} />
          {g.speed_now != null && (
            <div className="mt-3">
              <div className="mb-1 flex justify-between text-small text-ink-2 tabular-nums">
                <span>{bi(`मिनेटमा ${speed} शब्द`, `${speed} words a minute`)}</span>
                <span className="text-ink-3">{bi(`मार्गदर्शन: ${g.benchmark}`, `Guide: ${g.benchmark}`)}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-line" role="img" aria-label={bi(`मिनेटमा ${g.benchmark} मध्ये ${speed} शब्द`, `${speed} of ${g.benchmark} words a minute`)}>
                <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (speed / g.benchmark) * 100)}%` }} />
              </div>
              <p className="m-0 mt-1 text-caption text-ink-3">
                {lang === 'ne'
                  ? bi('मार्गदर्शन: कक्षा ३ सम्म मिनेटमा ४५ शब्द (नेपालको मापदण्ड)। परीक्षा होइन।', 'Guide: 45 words a minute by grade 3 (Nepal\'s benchmark). Not a test.')
                  : bi('मार्गदर्शन: कक्षा १ को अन्त्यसम्म मिनेटमा ६० शब्द। परीक्षा होइन।', 'Guide: 60 words a minute by the end of grade 1. Not a test.')}
              </p>
            </div>
          )}
        </>
      )}
    </section>
  )
}

const TIMES = [
  { m: 7 * 60, ne: 'बिहान ७:००', en: 'Morning 7:00' },
  { m: 16 * 60 + 30, ne: 'स्कुलपछि ४:३०', en: 'After school 4:30' },
  { m: 18 * 60 + 30, ne: 'साँझ ६:३०', en: 'Evening 6:30' },
  { m: 20 * 60, ne: 'सुत्नुअघि ८:००', en: 'Bedtime 8:00' },
]

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** The parent's plan (days a week, a usual time or their own), the week so far, and a calendar
 * reminder: straight into Google Calendar when signed in with Google, else (and always) a .ics file. */
export function PlanCard({ learner }: { learner: Learner }) {
  const [days, setDays] = useState(Number(learner.settings.days_per_week ?? 5))
  const [time, setTime] = useState(Number(learner.settings.reading_time ?? 18 * 60 + 30))
  const [custom, setCustom] = useState(() => !TIMES.some((t) => t.m === time))
  const [google, setGoogle] = useState<{ clientId: string; email: string } | null>(null)
  const [cal, setCal] = useState<{ state: 'idle' | 'busy' | 'done' | 'error'; link?: string | null }>({ state: 'idle' })
  useEffect(() => {
    api.family()
      .then((f) => {
        if (f.email && f.google_client_id) {
          setGoogle({ clientId: f.google_client_id, email: f.email })
          preloadGoogle()
        }
      })
      .catch(() => {})
  }, [])
  const saving = useRef<Promise<unknown>>(Promise.resolve())
  const save = (d: number, t: number) => {
    setDays(d)
    setTime(t)
    if (cal.state !== 'busy') setCal({ state: 'idle' }) // the calendar has the old plan now
    saving.current = api.setPlan(learner.id, d, t).catch(() => {})
  }
  const toGoogle = () => {
    if (!google) return
    setCal({ state: 'busy' })
    saving.current
      .then(() => addPlanToGoogle(learner.id, google.clientId, google.email))
      .then((link) => setCal({ state: 'done', link }))
      .catch(() => setCal({ state: 'error' }))
  }
  const read = weekDays(learner.read_at ?? []).filter((x) => x.read).length
  const chip = (on: boolean) => `min-h-10 rounded-md border px-3 text-body ${on ? 'border-primary bg-primary-soft text-primary' : 'border-line-strong hover:bg-paper-sunken'}`
  const button = 'inline-flex min-h-10 items-center gap-2 rounded-md border border-line-strong px-3 text-body hover:bg-paper-sunken'
  return (
    <section className="mb-6 rounded-md border border-line bg-card p-4">
      <h2 className="m-0 mb-1 flex items-center gap-2 text-h2 font-semibold"><CalendarPlus size={20} /> {bi('पढ्ने योजना', 'Reading plan')}</h2>
      <p className="m-0 mb-3 text-small text-ink-3">
        {bi(`यो हप्ता ${days} मध्ये ${read} दिन पढ्यो।`, `This week: ${read} of ${days} planned days.`)}{' '}
        {bi('छोटो र नियमित पढाइ सबैभन्दा राम्रो।', 'Short and regular works best.')}
      </p>
      <div className="mb-3"><WeekDays readAt={learner.read_at ?? []} lang={uiLang()} size="sm" /></div>
      <div className="mb-2 text-small font-semibold">{bi('हप्तामा कति दिन', 'Days a week')}</div>
      <div className="mb-3 flex flex-wrap gap-2">
        {[3, 4, 5, 6, 7].map((d) => (
          <button key={d} type="button" aria-pressed={days === d} onClick={() => save(d, time)} className={chip(days === d)}>{d}</button>
        ))}
      </div>
      <div className="mb-2 text-small font-semibold">{bi('कहिले', 'When')}</div>
      <div className="mb-3 flex flex-wrap gap-2">
        {TIMES.map((t) => (
          <button key={t.m} type="button" aria-pressed={!custom && time === t.m} onClick={() => { setCustom(false); save(days, t.m) }} className={chip(!custom && time === t.m)}>
            {bi(t.ne, t.en)}
          </button>
        ))}
        <button type="button" aria-pressed={custom} onClick={() => setCustom(true)} className={`${chip(custom)} inline-flex items-center gap-1`}>
          <Clock size={16} /> {bi('आफ्नै समय', 'Own time')}
        </button>
      </div>
      {custom && (
        <label className="mb-3 flex items-center gap-2 text-small text-ink-2">
          {bi('समय', 'Time')}
          <input type="time" value={hhmm(time)} step={300}
            onChange={(e) => {
              const [h, m] = e.target.value.split(':').map(Number)
              if (Number.isFinite(h) && Number.isFinite(m)) save(days, h * 60 + m)
            }}
            className="min-h-10 rounded-md border border-line-strong bg-card px-3 font-mono text-body tabular-nums focus-visible:border-primary" />
        </label>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {google && (
          <button type="button" onClick={toGoogle} disabled={cal.state === 'busy'} className={`${button} disabled:opacity-60`}>
            {cal.state === 'done' ? <CalendarCheck size={18} /> : <CalendarPlus size={18} />}
            {cal.state === 'done'
              ? bi('Google क्यालेन्डरमा राखियो', 'Added to Google Calendar')
              : cal.state === 'busy'
                ? bi('राख्दै...', 'Adding...')
                : bi('Google क्यालेन्डरमा राख्नुहोस्', 'Add to Google Calendar')}
          </button>
        )}
        <a href={api.planCalendarUrl(learner.id)} download className={button}>
          {google ? <Download size={18} /> : <CalendarPlus size={18} />}
          {google ? bi('क्यालेन्डर फाइल (.ics)', 'Calendar file (.ics)') : bi('फोनको क्यालेन्डरमा राख्नुहोस्', 'Add to your phone calendar')}
        </a>
      </div>
      {cal.state === 'done' && cal.link && (
        <p className="m-0 mt-2 text-small text-ink-2">
          {bi(`${google?.email} मा।`, `In ${google?.email}.`)}{' '}
          <a href={cal.link} target="_blank" rel="noreferrer" className="text-primary underline">{bi('हेर्नुहोस्', 'Open it')}</a>
        </p>
      )}
      {cal.state === 'error' && (
        <p className="m-0 mt-2 text-small text-omitted">
          {bi('Google क्यालेन्डरमा राख्न सकिएन। फेरि प्रयास गर्नुहोस्, वा फाइल डाउनलोड गर्नुहोस्।', 'Could not add to Google Calendar. Try again, or download the file.')}
        </p>
      )}
    </section>
  )
}

/** One thing to do today: talk about the latest story (talk about a story builds understanding). */
export function AskYourChild({ name, title }: { name: { ne: string; en: string }; title: string | null }) {
  if (!title) return null
  return (
    <section className="mb-6 flex gap-3 rounded-md border border-line bg-card p-4">
      <MessageCircle size={20} className="mt-0.5 shrink-0 text-primary" />
      <div>
        <h2 className="m-0 mb-1 text-h3 font-semibold">{bi('आजको एउटा कुरा', 'One thing today')}</h2>
        <p className="m-0 text-body">
          {bi(`${name.ne}लाई सोध्नुहोस्: "${title}" कथामा के भयो?`, `Ask ${name.en}: what happened in "${title}"?`)}
        </p>
        <p className="m-0 mt-1 text-small text-ink-3">
          {bi('कथाबारे सँगै कुरा गर्दा बुझाइ बढ्छ। कथालाई उसको आफ्नै जीवनसँग जोड्नुहोस्।',
            "Talking about a story together builds understanding. Link it to their own life.")}
        </p>
      </div>
    </section>
  )
}
