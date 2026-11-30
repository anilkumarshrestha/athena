import { Sparkles } from 'lucide-react'
import type { components } from '../api-types'
import type { Language } from '../api'
import { phraseUrl, useSayOnShow } from '../speech'
import { SpeakButton } from './SpeakButton'

type Choice = components['schemas']['ChoiceOut']

// "Which story today?" Three picture tiles, all stories this child can read. The child
// picks by picture; the small label is for the adult. The prepared one opens instantly.
export function StoryChoice({ lang, choices, onPick }: { lang: Language; choices: Choice[]; onPick: (theme: string) => void }) {
  const isNe = lang === 'ne'
  const line = phraseUrl(lang, 'which_story')
  useSayOnShow(line)
  return (
    <section className="mx-auto w-full max-w-story">
      <div className="mb-6 flex items-center justify-center gap-3">
        <h1 className={`m-0 ${isNe ? 'font-story-ne' : 'font-story-en'} text-child-title font-bold`}>
          {isNe ? 'आज कुन कथा पढ्ने?' : 'Which story today?'}
        </h1>
        <SpeakButton urls={[line]} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {choices.map((c) => (
          <button
            key={c.theme}
            type="button"
            onClick={() => {
              onPick(c.theme)
            }}
            className="relative flex flex-row items-center gap-4 rounded-2xl border-2 border-b-4 border-line bg-card p-3 text-left transition-colors duration-150 hover:bg-paper-sunken active:translate-y-1 sm:flex-col sm:text-center"
          >
            {c.ready && (
              <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-sun px-2 py-0.5 text-caption font-semibold text-on-sun">
                <Sparkles size={14} /> {isNe ? 'तयार' : 'ready'}
              </span>
            )}
            <img src={c.picture_url} alt="" className="size-24 shrink-0 rounded-xl object-cover sm:size-36" />
            {/* one label, in the story's language */}
            <span className={`block ${isNe ? 'font-story-ne' : 'font-story-en'} text-child-label font-semibold`}>
              {isNe ? c.label_ne : c.label_en}
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
