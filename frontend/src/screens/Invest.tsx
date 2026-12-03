import { ArrowUpRight, BookOpenCheck, Globe2, School, ShieldCheck, Sprout } from 'lucide-react'
import { useEffect, useState } from 'react'
import { SiteHeader } from '../components/SiteHeader'
import { Stat } from '../components/Stat'
import { onUiLang, setUiLang, uiLang, type UiLang } from '../ui'

// /invest: for people who may fund Athena. Linked only from the public pages' top bar
// (SiteHeader), never from the app. Every number here is measured (README, presentation/QA_PRACTICE.md);
// no partner is signed yet, so none is implied. The one action opens the interest form.

const FORM = 'https://forms.gle/gvCKvYn5VniL9PJDA'

const T = {
  en: {
    title: 'Invest in Athena',
    lead: 'A reading friend that writes each child a story they can actually read, in Nepali and English, and grows with them letter by letter. It is live today. We are looking for partners to take it from a pilot to every classroom that needs it.',
    cta: 'Tell us you are interested',
    ctaNote: 'A short Google form. We reply to every message.',
    stats: [
      ['Grade 2 reading speed in Nepal', '12', 'words a minute on average; the national target is 45'],
      ['Unreadable words that reached a child', '0', 'in 400 test stories: code checks every word'],
      ['Cost a child a month', '$2.40', 'at most; about $0.50 without new pictures'],
      ['Pilot', '6', 'children, classes 1 to 3, Bagmati Boarding School'],
    ],
    whyTitle: 'Why Athena',
    why: [
      ['The problem is specific', 'Every child who struggles to read struggles in a specific way. Fixed books cannot match the letters one child knows today; a book with one unknown letter on every page is a book they cannot read alone.'],
      ['Athena writes the book', 'Gemini writes a story about what the child loves; our code checks every word against what the child can read before they see it, then listens as they read aloud.'],
      ['Built to scale cheaply', 'One cloud service that grows by adding instances. Stories cost about 8 cents with a picture, under a cent without, and ready-made shelves bring it lower.'],
    ],
    modelTitle: 'How it is paid for',
    model: 'Families use it free. Schools, NGOs and education programmes pay per class: about $70 a month for 30 children reading every day, falling toward 50 cents a child with shared pictures and ready-made stories.',
    useTitle: 'What funding does',
    uses: [
      'A measured learning study: the same children, reading speed before and after',
      'Offline packs and printed story shelves for classrooms with few devices',
      'A teacher class view with reading groups',
      'Better English stories at the largest story size',
      'A second language family: Hindi and Marathi use the same script',
    ],
    honest: 'Where we are: a live product, a first school pilot, no partner signed yet. Evidence first, then scale.',
    closeTitle: 'Talk to us',
    closeText: 'Funders, NGOs, schools and education programmes: tell us who you are and what you are looking for.',
    closeCta: 'Open the form',
    newTab: '(opens in a new tab)',
  },
  ne: {
    title: 'Athena मा लगानी गर्नुहोस्',
    lead: 'हरेक बच्चालाई उसले साँच्चै पढ्न सक्ने कथा लेखिदिने पढाइ-साथी, नेपाली र अङ्ग्रेजीमा, जो अक्षर-अक्षर गर्दै बच्चासँगै बढ्छ। यो आज नै चलिरहेको छ। परीक्षणबाट आवश्यक हरेक कक्षाकोठासम्म पुर्‍याउन हामी साझेदार खोज्दैछौँ।',
    cta: 'चासो छ भनी जानकारी दिनुहोस्',
    ctaNote: 'छोटो Google फारम। हामी हरेक सन्देशको जवाफ दिन्छौँ।',
    stats: [
      ['नेपालमा कक्षा २ को पढ्ने गति', '12', 'मिनेटमा औसत शब्द; राष्ट्रिय लक्ष्य ४५'],
      ['बच्चासम्म पुगेका नपढिने शब्द', '0', '४०० परीक्षण कथामा: हरेक शब्द कोडले जाँच्छ'],
      ['एक बच्चाको मासिक खर्च', '$2.40', 'बढीमा; नयाँ चित्र बिना करिब $0.50'],
      ['परीक्षण', '6', 'बच्चा, कक्षा १ देखि ३, बागमती बोर्डिङ स्कुल'],
    ],
    whyTitle: 'किन Athena',
    why: [
      ['समस्या हरेक बच्चामा फरक', 'पढ्न गाह्रो हुने हरेक बच्चाको गाह्रो फरक हुन्छ। तयारी किताबले एउटा बच्चाले आज चिनेका अक्षरसँग मेल खान सक्दैनन्; हरेक पानामा एउटा नचिनेको अक्षर भएको किताब बच्चाले एक्लै पढ्न सक्दैन।'],
      ['Athena किताब लेख्छ', 'Gemini ले बच्चालाई मन पर्ने कुराबारे कथा लेख्छ; बच्चाले देख्नुअघि हाम्रो कोडले हरेक शब्द जाँच्छ, अनि ठूलो स्वरले पढ्दा सुन्छ।'],
      ['सस्तोमा फैलिन सक्ने', 'एउटै क्लाउड सेवा, आवश्यक परे थप्दै जान सकिने। चित्रसहित एउटा कथा करिब ८ सेन्ट, चित्र बिना एक सेन्टभन्दा कम, र तयारी कथाले अझ घटाउँछ।'],
    ],
    modelTitle: 'खर्च कसले बेहोर्छ',
    model: 'परिवारका लागि नि:शुल्क। विद्यालय, संस्था र शिक्षा कार्यक्रमले कक्षा अनुसार तिर्छन्: हरेक दिन पढ्ने ३० बच्चाको कक्षाका लागि महिनामा करिब $70, साझा चित्र र तयारी कथाले एक बच्चा ५० सेन्टतिर झर्छ।',
    useTitle: 'लगानीले के गर्छ',
    uses: [
      'मापन गरिएको सिकाइ अध्ययन: उही बच्चाहरूको पढ्ने गति, पहिले र पछि',
      'कम उपकरण भएका कक्षाका लागि अफलाइन प्याक र छापिएका कथा',
      'पढ्ने समूहसहित शिक्षकको कक्षा दृश्य',
      'ठूला कथामा अझ राम्रो अङ्ग्रेजी',
      'अर्को भाषा परिवार: हिन्दी र मराठी उही लिपि प्रयोग गर्छन्',
    ],
    honest: 'हामी कहाँ छौँ: चलिरहेको उत्पादन, पहिलो विद्यालय परीक्षण, अहिलेसम्म कुनै साझेदार सम्झौता छैन। पहिले प्रमाण, अनि विस्तार।',
    closeTitle: 'हामीसँग कुरा गर्नुहोस्',
    closeText: 'लगानीकर्ता, संस्था, विद्यालय र शिक्षा कार्यक्रम: तपाईं को हो र के खोज्दै हुनुहुन्छ, भन्नुहोस्।',
    closeCta: 'फारम खोल्नुहोस्',
    newTab: '(नयाँ ट्याबमा खुल्छ)',
  },
} as const

const WHY_ICONS = [BookOpenCheck, ShieldCheck, Globe2]

export function Invest() {
  const [lang, setLang] = useState<UiLang>(uiLang)
  useEffect(() => onUiLang(setLang), [])
  const t = T[lang]
  const font = lang === 'ne' ? 'font-story-ne' : 'font-ui'

  const card = 'rounded-2xl border-2 border-b-4 border-line bg-card p-6'
  const button = 'flex min-h-16 w-full items-center justify-center gap-2 rounded-xl px-6 text-child-label active:translate-y-1 md:inline-flex md:w-auto'
  const primary = `${button} border-b-4 border-primary-hover bg-primary font-bold text-on-primary`
  const secondary = `${button} border-2 border-b-4 border-line-strong bg-card font-semibold text-ink`

  return (
    <main className={`mx-auto box-content max-w-[1100px] px-4 pb-16 pt-8 ${font} md:px-8`}>
      <SiteHeader lang={lang} onLang={setUiLang} page="invest" />

      <section className="mb-12 max-w-prose">
        <h1 className="m-0 mb-4 text-display font-bold">{t.title}</h1>
        <p className="m-0 mb-6 text-lead text-ink-2">{t.lead}</p>
        <a href={FORM} target="_blank" rel="noopener noreferrer" className={primary}>
          {t.cta} <ArrowUpRight size={26} aria-hidden />
          <span className="sr-only">{t.newTab}</span>
        </a>
        <p className="m-0 mt-3 text-body text-ink-3">{t.ctaNote}</p>
      </section>

      <section className="mb-12 grid grid-cols-2 gap-4 font-ui md:grid-cols-4">
        {t.stats.map(([label, value, hint]) => (
          <Stat key={label} label={label} value={value} hint={hint} />
        ))}
      </section>

      <section className="mb-12">
        <h2 className="m-0 mb-4 text-h2 font-bold">{t.whyTitle}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {t.why.map(([title, text], i) => {
            const Icon = WHY_ICONS[i]
            return (
              <article key={title} className={card}>
                <Icon size={32} className="mb-3 text-ink-2" aria-hidden />
                <h3 className="m-0 mb-2 text-h3 font-bold">{title}</h3>
                <p className="m-0 text-body text-ink-2">{text}</p>
              </article>
            )
          })}
        </div>
      </section>

      <section className="mb-12 grid gap-4 md:grid-cols-2">
        <article className={card}>
          <School size={32} className="mb-3 text-ink-2" aria-hidden />
          <h2 className="m-0 mb-2 text-h2 font-bold">{t.modelTitle}</h2>
          <p className="m-0 text-body text-ink-2">{t.model}</p>
        </article>
        <article className={card}>
          <Sprout size={32} className="mb-3 text-ink-2" aria-hidden />
          <h2 className="m-0 mb-2 text-h2 font-bold">{t.useTitle}</h2>
          <ul className="m-0 grid list-disc gap-2 pl-6 text-body text-ink-2">
            {t.uses.map((u) => (
              <li key={u}>{u}</li>
            ))}
          </ul>
        </article>
      </section>

      <p className="m-0 mb-12 flex items-start gap-2 text-body text-ink-2">
        <ShieldCheck size={20} className="mt-1 shrink-0" aria-hidden /> {t.honest}
      </p>

      <section className={`${card} flex flex-col items-start gap-4`}>
        <h2 className="m-0 text-h2 font-bold">{t.closeTitle}</h2>
        <p className="m-0 max-w-prose text-body text-ink-2">{t.closeText}</p>
        <a href={FORM} target="_blank" rel="noopener noreferrer" className={secondary}>
          {t.closeCta} <ArrowUpRight size={24} aria-hidden />
          <span className="sr-only">{t.newTab}</span>
        </a>
      </section>
    </main>
  )
}
