import { ArrowLeft } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, type Language, type Learner, type LetterMap as Map } from '../api'
import { DotLoader } from '../components/DotLoader'
import { LetterMap } from '../components/LetterMap'
import { SpeakButton } from '../components/SpeakButton'
import { showsLevelNumbers } from '../learner'
import { phraseUrl, useSayOnShow } from '../speech'

// The child's Letter Map (/map/<id>/<lang>): every reading level as an island of letters,
// scrolled to where they are now. Tap a letter to hear it.
export function MapScreen({ learnerId, lang, onBack }: { learnerId: string; lang: Language; onBack: () => void }) {
  const [l, setL] = useState<Learner | null>(null)
  const [map, setMap] = useState<Map | null>(null)
  const isNe = lang === 'ne'
  const line = phraseUrl(lang, 'map_title')
  useEffect(() => {
    api.learner(learnerId).then(setL).catch(onBack)
    api.letterMap(learnerId, lang).then(setMap).catch(onBack)
  }, [learnerId, lang, onBack])
  useSayOnShow(map && line)

  return (
    <main className="mx-auto box-content max-w-story px-4 pb-16 pt-4 md:px-8">
      <div className="mb-4 flex items-center gap-3">
        <button type="button" onClick={onBack} aria-label="Back" className="flex size-tap-core shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-paper-sunken">
          <ArrowLeft size={32} strokeWidth={1.75} />
        </button>
        <h1 className={`m-0 flex-1 ${isNe ? 'font-story-ne' : 'font-story-en'} text-child-title font-bold`}>
          {isNe ? 'मेरा अक्षरहरू! एउटा छोएर सुन।' : 'My letters! Tap one to hear it.'}
        </h1>
        <SpeakButton urls={[line]} />
      </div>
      {!map || !l ? <DotLoader /> : <LetterMap map={map} lang={lang} avatarUrl={l.avatar_url} numbers={showsLevelNumbers(l)} />}
    </main>
  )
}
