import { RedPanda } from './RedPanda'
import type { Language } from '../api'
import { phraseUrl, useSayOnShow } from '../speech'
import { SpeakButton } from './SpeakButton'

// The calm screen when the parent's daily limit is reached (UX_AUDIT §7): warm and final, in the
// language the child is learning only (one language per child screen). Never "time's up" or a countdown.
const LINES: Record<'read' | 'play', Record<Language, string>> = {
  read: { ne: 'आजलाई यति नै! भोलि फेरि पढौँ।', en: "That's all for today. Let's read again tomorrow!" },
  play: { ne: 'आजलाई यति नै! भोलि फेरि खेलौँ।', en: "That's all for today. Let's play again tomorrow!" },
}

export function timeUpLine(lang: Language, kind: 'read' | 'play' = 'read'): string {
  return LINES[kind][lang]
}

export function TimeUp({ lang, kind = 'read' }: { lang: Language; kind?: 'read' | 'play' }) {
  const line = phraseUrl(lang, kind === 'read' ? 'limit_read' : 'limit_play')
  useSayOnShow(line)
  return (
    <section className="flex flex-col items-center gap-4 rounded-2xl border-2 border-b-4 border-line bg-card p-12 text-center">
      <RedPanda mood="sleeping" size="lg" label={timeUpLine(lang, kind)} />
      <p className={`m-0 ${lang === 'ne' ? 'font-story-ne' : 'font-story-en'} text-child-title font-bold`}>{timeUpLine(lang, kind)}</p>
      <SpeakButton urls={[line]} />
    </section>
  )
}
