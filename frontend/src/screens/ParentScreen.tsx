import { AlertTriangle, ArrowLeft, Clock, Trash2 } from 'lucide-react'
import { learns } from '../learner'
import { AskYourChild, GrowthCard, PlanCard } from '../components/GrowthCard'
import { useEffect, useState } from 'react'
import type { components } from '../api-types'
import { api, type Language } from '../api'
import { DotLoader } from '../components/DotLoader'
import { ContentControls } from '../components/ContentControls'
import { ProfileSettings } from '../components/ProfileSettings'
import { StageBadge } from '../components/StageBadge'
import { MATHS_LEVEL, MathsProgress } from '../components/MathsProgress'
import { ProfileInsights } from '../components/ProfileInsights'
import { Stat } from '../components/Stat'
import { Tabs } from '../components/Tabs'
import { UnitChip } from '../components/UnitChip'
import { SpeedChart } from '../components/SpeedChart'
import { EN_DAYS, NE_DAYS } from '../components/WeekDays'
import { unitGlyph } from '../units'
import { go } from '../nav'
import { bi, nameIn, uiLang } from '../ui'

type Dashboard = components['schemas']['DashboardOut']
type Activities = components['schemas']['ActivitiesOut']
type History = components['schemas']['HistoryItemOut'][]

export type ParentTab = 'today' | 'progress' | 'stories' | 'settings'

const LIMITS = [0, 15, 30, 60] as const // or the parent types their own (5-240)
const glyph = unitGlyph // matras on a dotted circle: ◌ै

// Parent view (DESIGN.md §7): plain language in the interface language, what to do next, split into four tabs
// so each one stays short. No scores shown to the child.
export function ParentScreen({ learnerId, tab, onBack }: { learnerId: string; tab: ParentTab; onBack: () => void }) {
  const [d, setD] = useState<Dashboard | null>(null)
  const [lang, setLang] = useState<Language>('en')
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<History | null>(null)

  useEffect(() => {
    api
      .dashboard(learnerId)
      .then((x) => {
        setD(x)
        if (!learns(x.learner, 'en')) setLang('ne') // English first, unless the child reads Nepali only
      })
      .catch((e) => setError(String(e.message ?? e)))
    api.history(learnerId).then(setHistory).catch(() => {})
  }, [learnerId])

  if (error) return <p className="p-8 text-omitted">{error}</p>
  if (!d) return <div className="p-8"><DotLoader /></div>

  const name = d.learner.name
  const langs = (['en', 'ne'] as const).filter((l) => learns(d.learner, l)) // only what the child learns
  const tabs = [
    { id: 'today' as const, label: bi('आज', 'Today') },
    { id: 'progress' as const, label: bi('प्रगति', 'Progress') },
    { id: 'stories' as const, label: bi('कथाहरू', 'Stories'), count: history?.length },
    { id: 'settings' as const, label: bi('सेटिङ', 'Settings') },
  ]
  const langSwitch = (
    <Tabs size="sm" label={bi('भाषा', 'Language')} value={lang} onChange={setLang} className="mb-6"
      tabs={langs.map((l) => ({ id: l, label: l === 'ne' ? bi('नेपाली पढाइ', 'Nepali reading') : bi('अङ्ग्रेजी पढाइ', 'English reading') }))} />
  )

  return (
    <main className="mx-auto max-w-[960px] px-4 py-8 font-ui md:px-8">
      <button type="button" onClick={onBack} className="mb-6 flex min-h-10 items-center gap-2 text-body text-ink-2 hover:text-ink">
        <ArrowLeft size={20} strokeWidth={1.75} /> {bi('ठूला मान्छेका लागि', 'Grown-ups')}
      </button>
      <h1 className="m-0 mb-1 text-display font-semibold">
        {nameIn(name)}
      </h1>
      <p className="m-0 mb-4 text-body text-ink-3">
        {bi('अभिभावकका लागि: पढाइ कस्तो चल्दै छ र घरमा कसरी सघाउने।', "For parents: how it's going and how to help at home.")}
      </p>
      {d.learner.profile.demo_copy && (
        <p className="m-0 mb-4 rounded-md border border-line bg-paper-sunken px-3 py-2 text-small text-ink-2">
          {bi(
            'नमुना: यो पृष्ठमा के देखिन्छ भनेर बुझ्न बनाइएको एक हप्ता। तपाईंका आफ्नै बच्चाहरू खाली सुरु हुन्छन्।',
            'Sample data: a made-up week so you can see what this view shows. Your own children start empty.',
          )}
        </p>
      )}

      <Tabs label={bi('भाग', 'Sections')} tabs={tabs} value={tab} className="mb-6"
        onChange={(t) => go(t === 'today' ? `/parent/${learnerId}` : `/parent/${learnerId}/${t}`, true)} />

      {tab === 'today' && <>{langSwitch}<TodayTab d={d} learnerId={learnerId} lang={lang} /></>}
      {tab === 'progress' && <>{langSwitch}<ProgressTab d={d} learnerId={learnerId} lang={lang} /></>}
      {tab === 'stories' && <StoriesTab learnerId={learnerId} history={history} />}
      {tab === 'settings' && <SettingsTab d={d} setD={setD} learnerId={learnerId} onDeleted={onBack} />}
    </main>
  )
}

type TabProps = { d: Dashboard; learnerId: string; lang: Language }

// Today: has my child grown, one thing to do today, and what to practise at home (UX_AUDIT §8.3).
function TodayTab({ d, learnerId, lang }: TabProps) {
  const [acts, setActs] = useState<Activities | null>(null)
  useEffect(() => {
    setActs(null)
    api.activities(learnerId, lang).then(setActs).catch(() => {})
  }, [learnerId, lang])

  const w = d.week[lang]
  const name = d.learner.name
  const story = lang === 'ne' ? 'font-story-ne' : 'font-story-en'
  const ui = uiLang() === 'ne' ? 'font-story-ne' : '' // the grown-up's text, in the interface language
  // the latest story read in this language (newest first), for "ask your child"
  const lastTitle = (d.recent as { lang?: string; title?: string }[]).find((s) => s.lang === lang && s.title && s.title !== 'letters')?.title ?? null

  return (
    <>
      <GrowthCard learnerId={learnerId} lang={lang} />
      <AskYourChild name={{ ne: name.ne ?? name.en, en: name.en ?? name.ne }} title={lastTitle} />

      {w.struggling.length > 0 && (
        <section className="mb-6 flex gap-3 rounded-md border-2 border-substituted bg-substituted-soft p-4">
          <AlertTriangle className="shrink-0 text-substituted" size={24} />
          <div>
            <p className="m-0 font-semibold">
              {bi(
                `${name.ne || name.en}लाई ${w.struggling.map(glyph).join(', ')} गाह्रो भइरहेको छ`,
                `${name.en || name.ne} is finding ${w.struggling.map(glyph).join(', ')} hard`,
              )}
            </p>
            <p className="m-0 mt-1 text-small text-ink-2">
              {bi(
                'हालै दुई पटक गलत पढियो। कथाहरूले यसलाई बिस्तारै अभ्यास गराइरहन्छन्; तलका क्रियाकलापले घरमा सघाउँछन्।',
                'Read wrong twice recently. Stories will keep practising it gently; the activities below help at home.',
              )}
            </p>
          </div>
        </section>
      )}

      <h2 className="mb-1 mt-8 text-h2 font-semibold">{bi('घरमा अभ्यास', 'At home')}</h2>
      <p className="m-0 mb-3 text-small text-ink-3">
        {bi('अहिले अभ्यास गर्दै', 'Practising now')}: {(acts?.practicing ?? d.practicing[lang]).map(glyph).join(' ') || '—'}
      </p>
      {!acts ? (
        <div className="flex items-center gap-3 text-small text-ink-3"><DotLoader /> {bi('सुझाव तयार गर्दै…', 'preparing ideas…')}</div>
      ) : (
        <>
          {acts.practice_words.length > 0 && (
            <div className="mb-4">
              <p className="m-0 mb-2 text-small text-ink-2">
                {bi(`${name.ne || name.en}ले पढ्न सक्ने, यिनको अभ्यास हुने शब्द:`, `Words ${name.en || name.ne} can read that practise these:`)}
              </p>
              <div className={`flex flex-wrap gap-2 ${story} text-child-label`}>
                {acts.practice_words.map((x) => (
                  <span key={x} className="rounded-md border-2 border-line bg-card px-3 py-1">{x}</span>
                ))}
              </div>
            </div>
          )}
          <div className="grid gap-3 md:grid-cols-3">
            {acts.activities.map((a, i) => (
              <article key={i} className="rounded-md border border-line bg-card p-4">
                <h3 className={`m-0 mb-2 text-h3 font-semibold ${ui}`}>{bi(String(a.title_ne), String(a.title_en))}</h3>
                <p className={`m-0 mb-2 text-body ${ui}`}>{bi(String(a.how_ne), String(a.how_en))}</p>
                {Array.isArray(a.child_words) && a.child_words.length > 0 && (
                  <p className={`m-0 ${story} text-body font-semibold`}>{(a.child_words as string[]).join(' · ')}</p>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </>
  )
}

// Progress: where the child is, this week in numbers, what they learned, the profile, maths.
function ProgressTab({ d, learnerId, lang }: TabProps) {
  const w = d.week[lang]
  const s = d.learner.stage[lang]
  const what = lang === 'ne' ? bi('अक्षर', 'letters') : bi('ध्वनि', 'sounds')
  const maths = d.learner.maths_level[lang] ?? 1
  return (
    <>
      <h2 className="mb-3 mt-0 flex flex-wrap items-center gap-2 text-h2 font-semibold">
        {bi('अहिले', 'Now')} <StageBadge stage={s} lang={lang} />
      </h2>
      <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label={`${what} ${bi('सिकेका', 'mastered')}`} value={`${s.mastered} / ${s.total}`}
          hint={s.next_name ? bi(`${s.next_name} सम्म अझै ${s.next_at - s.mastered}`, `${s.next_at - s.mastered} more to ${s.next_name}`) : undefined} />
        <Stat label={bi('कथाको आकार', 'Story size')} value={`${d.learner.level[lang] ?? 1} / 6`} />
        <Stat label={bi('गणित तह', 'Maths level')} value={String(maths)}
          hint={MATHS_LEVEL[maths as keyof typeof MATHS_LEVEL] && bi(MATHS_LEVEL[maths as keyof typeof MATHS_LEVEL].ne, MATHS_LEVEL[maths as keyof typeof MATHS_LEVEL].en)} />
      </div>

      <h2 className="mb-3 text-h2 font-semibold">{bi('यो हप्ता', 'This week')}</h2>
      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={bi('कथा', 'Stories')} value={String(w.stories)} />
        <Stat label={bi('पढेका शब्द', 'Words read')} value={String(w.words_read)} />
        <Stat label={bi('शुद्धता', 'Accuracy')} value={w.mean_accuracy == null ? '—' : `${Math.round(w.mean_accuracy * 100)}%`} />
        <Stat label={bi('शब्द/मिनेट', 'Words/min')} value={w.mean_wcpm == null ? '—' : String(w.mean_wcpm)} />
      </div>
      <DayBars perDay={w.per_day} />

      <SpeedChart learnerId={learnerId} lang={lang} name={d.learner.name.en ?? d.learner.name.ne} />

      {(w.mastered.length > 0 || w.introduced.length > 0) && (
        <section className="mb-8">
          <h2 className="mb-3 text-h2 font-semibold">{bi('सिकेका अक्षर', 'Learned')}</h2>
          <div className="flex flex-wrap gap-2">
            {w.mastered.map((u) => <UnitChip key={u} unit={u} state="mastered" lang={lang} changed="promoted" />)}
            {w.introduced.map((u) => <UnitChip key={u} unit={u} state="practicing" lang={lang} />)}
          </div>
          <p className="mt-2 text-small text-ink-3">
            {bi('हरियो: अब ढुक्कसँग पढ्छ। पहेँलो: यो हप्ता सिक्न थालेको।', 'Green: now reads it confidently. Amber: started learning it this week.')}
          </p>
        </section>
      )}

      <ProfileInsights learnerId={learnerId} lang={lang} />
      <MathsProgress learnerId={learnerId} lang={lang} name={d.learner.name} />
    </>
  )
}

// Stories: every story the child got, a human-reviewable log, newest first.
function StoriesTab({ learnerId, history }: { learnerId: string; history: History | null }) {
  if (!history) return <DotLoader />
  if (history.length === 0) return <p className="m-0 text-body text-ink-3">{bi('अहिलेसम्म कुनै कथा छैन।', 'No stories yet.')}</p>
  return (
    <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
      {history.map((h) => (
        <a key={h.story_id} href={`/parent/${learnerId}/story/${h.story_id}`}
          className="flex gap-3 rounded-md border border-line bg-card p-3 hover:bg-paper-sunken">
          <div className="size-16 shrink-0 overflow-hidden rounded-md bg-paper-sunken">
            {h.image_url && <img src={h.image_url} alt="" className="size-full object-cover" />}
          </div>
          <div className="min-w-0">
            <div className={`truncate ${h.lang === 'ne' ? 'font-story-ne' : 'font-story-en'} text-body font-semibold`}>{h.title}</div>
            <div className="font-mono text-caption text-ink-3 tabular-nums">
              {new Date(h.at * 1000).toLocaleDateString(uiLang() === 'ne' ? 'ne-NP' : undefined)} · {h.lang === 'ne' ? 'ने' : 'EN'}
            </div>
            <div className="font-mono text-caption tabular-nums">
              {h.accuracy != null
                ? bi(`${Math.round(h.accuracy * 100)}% पढियो`, `${Math.round(h.accuracy * 100)}% read`)
                : h.read ? bi('पढियो', 'read') : bi('अझै पढेको छैन', 'not read yet')}
            </div>
          </div>
        </a>
      ))}
    </div>
  )
}

// Settings: everything a grown-up changes for this child, in one place.
function SettingsTab({ d, setD, learnerId, onDeleted }: Omit<TabProps, 'lang'> & { setD: (d: Dashboard) => void; onDeleted: () => void }) {
  const name = d.learner.name
  return (
    <>
      <PlanCard learner={d.learner} />

      <section className="mb-6 rounded-md border border-line bg-card p-4">
        <h2 className="m-0 mb-1 flex items-center gap-2 text-h2 font-semibold"><Clock size={20} /> {bi('दैनिक समय', 'Daily time')}</h2>
        <p className="m-0 mb-3 text-small text-ink-3">
          {bi(
            `आज ${d.used_today} मिनेट प्रयोग भयो। सीमा पुगेपछि ${name.ne}लाई "भोलि भेटौँ" देखाइन्छ।`,
            `Used today: ${d.used_today} min. When the limit is reached, ${name.en} sees "see you tomorrow".`,
          )}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {LIMITS.map((m) => (
            <button key={m} type="button" aria-pressed={d.daily_minutes === m}
              onClick={() => api.setDailyMinutes(learnerId, m).then(() => setD({ ...d, daily_minutes: m }))}
              className={`min-h-10 rounded-md border px-4 text-body ${d.daily_minutes === m ? 'border-primary bg-primary-soft text-primary' : 'border-line-strong hover:bg-paper-sunken'}`}>
              {m === 0 ? bi('सीमा छैन', 'No limit') : bi(`${m} मिनेट`, `${m} min`)}
            </button>
          ))}
          {/* their own number: shown selected when it isn't one of the presets */}
          <form className="flex items-center gap-2" onSubmit={(e) => {
            e.preventDefault()
            const m = Math.round(Number(new FormData(e.currentTarget).get('minutes')))
            if (m >= 5 && m <= 240) api.setDailyMinutes(learnerId, m).then(() => setD({ ...d, daily_minutes: m }))
          }}>
            <input name="minutes" type="number" min={5} max={240} inputMode="numeric" aria-label={bi('आफ्नै मिनेट', 'Own minutes')}
              defaultValue={(LIMITS as readonly number[]).includes(d.daily_minutes) ? '' : d.daily_minutes} placeholder={bi('अरू', 'Other')}
              className={`min-h-10 w-24 rounded-md border px-3 font-mono text-body ${(LIMITS as readonly number[]).includes(d.daily_minutes) ? 'border-line-strong' : 'border-primary bg-primary-soft text-primary'}`} />
            <button type="submit" className="min-h-10 rounded-md border border-line-strong px-3 text-body hover:bg-paper-sunken">{bi('राख्नुहोस्', 'Set')}</button>
          </form>
        </div>
      </section>

      <ProfileSettings learner={d.learner} onSaved={(learner) => setD({ ...d, learner })} />
      <ContentControls learnerId={learnerId} initial={d.learner.controls} />

      <div className="border-t border-line pt-6">
        <button type="button"
          onClick={async () => {
            if (!confirm(bi(`${name.ne || name.en} र उसको सबै प्रगति मेटाउने? यो फर्काउन सकिँदैन।`, `Delete ${name.en || name.ne} and all their progress? This cannot be undone.`))) return
            await api.deleteLearner(learnerId)
            onDeleted()
          }}
          className="flex min-h-10 items-center gap-2 rounded-md border border-omitted px-4 text-body text-omitted hover:bg-omitted-soft">
          <Trash2 size={18} /> {bi('यो बच्चा र उसको सबै प्रगति मेटाउनुहोस्', 'Delete this learner and their data')}
        </button>
      </div>
    </>
  )
}

// Stories per day, the last 7 days (oldest first, today last): the day under each bar and the
// count over it, so it reads without a scale. A day with none is a flat outline, not a gap.
function DayBars({ perDay }: { perDay: number[] }) {
  const max = Math.max(1, ...perDay)
  const ne = uiLang() !== 'en'
  const [today] = useState(() => new Date())
  const label = perDay.map((n, i) => {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (perDay.length - 1 - i)).getDay()
    return { n, day: (ne ? NE_DAYS : EN_DAYS)[day], today: i === perDay.length - 1 }
  })
  return (
    <figure className="m-0 mb-8">
      <ol className="m-0 flex h-28 list-none items-end gap-2 p-0" aria-label={bi('पछिल्ला ७ दिनका कथा', 'Stories each day, last 7 days')}>
        {label.map((b, i) => (
          <li key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="font-mono text-caption tabular-nums text-ink-2">{b.n}</span>
            {b.n > 0
              ? <div className="w-full max-w-12 rounded-t-sm bg-primary" style={{ height: `${(b.n / max) * 64}px` }} />
              : <div className="h-1 w-full max-w-12 rounded-sm border border-line-strong" />}
            <span className={`${ne ? 'font-story-ne' : ''} text-caption ${b.today ? 'font-semibold text-ink' : 'text-ink-3'}`}>{b.day}</span>
          </li>
        ))}
      </ol>
      <figcaption className="mt-1 text-caption text-ink-3">{bi('दिनदिनैका कथा, आज सबैभन्दा दायाँ', 'Stories each day; today is on the right')}</figcaption>
    </figure>
  )
}
