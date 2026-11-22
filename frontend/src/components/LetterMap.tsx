import { Check, Map as MapIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api, type Island, type Language, type LetterMap as Map } from '../api'
import { neNum } from './LevelStars'
import { LevelNumber } from './StageBadge'
import { UnitChip } from './UnitChip'

// DESIGN.md §6.14: the child's Letter Map. One island per reading level, holding that level's
// letters, so a child can see what a level contains and what comes next. Shape, not colour alone:
// done = leaf fill + tick; now = sun ring + the child's picture; ahead = dashed outline, "coming
// next", never a lock. Tap a letter to hear it ("क, कागको क"). Level numbers only for ages 9+:
// younger children read the path, not the number (NN/g: abstract goals aren't understood under 6).

function useLetterSound(lang: Language) {
  const playing = useRef<HTMLAudioElement | null>(null)
  useEffect(() => () => playing.current?.pause(), [])
  return (unit: string) => {
    playing.current?.pause()
    playing.current = new Audio(api.letterAudioUrl(lang, unit))
    playing.current.play().catch(() => {})
  }
}

const IslandCard = ({ island, current, lang, avatarUrl, numbers, play }: {
  island: Island; current: boolean; lang: Language; avatarUrl: string; numbers: boolean; play: (u: string) => void
}) => {
  const ahead = !island.done && !current
  return (
    <div
      data-island={island.n}
      className={`relative w-full rounded-2xl p-4 ${
        island.done ? 'border-2 border-b-4 border-leaf-edge bg-leaf-soft' : current ? 'border-2 border-b-4 border-sun-edge bg-card ring-4 ring-sun' : 'border-2 border-dashed border-line-strong bg-paper'
      }`}
    >
      <div className="mb-3 flex items-center gap-2">
        {island.done && <span className="flex size-8 items-center justify-center rounded-full bg-leaf text-on-primary"><Check size={20} strokeWidth={3} /></span>}
        {current && <img src={avatarUrl} alt="" className="size-12 rounded-full border-4 border-sun bg-card object-cover" />}
        {numbers && <LevelNumber n={island.n} size="lg" />}
      </div>
      <div className={`flex flex-wrap gap-2 ${ahead ? 'opacity-80' : ''}`}>
        {island.units.map((u) => (
          <button key={u.unit} type="button" onClick={() => play(u.unit)} aria-label={lang === 'ne' ? 'सुन' : 'Hear it'} className="rounded-lg">
            <UnitChip unit={u.unit} state={u.state} size="lg" lang={lang} />
          </button>
        ))}
      </div>
    </div>
  )
}

export function LetterMap({ map, lang, avatarUrl, numbers }: { map: Map; lang: Language; avatarUrl: string; numbers: boolean }) {
  const play = useLetterSound(lang)
  const box = useRef<HTMLDivElement | null>(null)
  const here = map.current // the island the child is on
  useEffect(() => {
    box.current?.querySelector(`[data-island="${here}"]`)?.scrollIntoView({ block: 'center' })
  }, [here])
  return (
    <div ref={box} className="flex flex-col gap-3">
      {map.islands.map((island, i) => (
        <div key={island.n} className={`flex flex-col ${i % 2 ? 'items-end' : 'items-start'}`}>
          {i > 0 && <span aria-hidden className={`mb-3 h-6 w-1 self-center rounded-full ${island.n <= map.current ? 'bg-leaf' : 'border-l-4 border-dotted border-line-strong'}`} />}
          <div className="w-11/12">
            <IslandCard island={island} current={island.n === map.current} lang={lang} avatarUrl={avatarUrl} numbers={numbers} play={play} />
          </div>
        </div>
      ))}
    </div>
  )
}

/** On the child's home: the ten islands as a row of dots, a tap from the full map. */
export function MapStrip({ learnerId, lang, numbers }: { learnerId: string; lang: Language; numbers: boolean }) {
  const [map, setMap] = useState<Map | null>(null)
  useEffect(() => {
    api.letterMap(learnerId, lang).then(setMap).catch(() => {})
  }, [learnerId, lang])
  if (!map) return null
  const isNe = lang === 'ne'
  return (
    <a href={`/map/${learnerId}/${lang}`}
      className="flex min-h-tap-core w-full items-center gap-3 rounded-2xl border-2 border-b-4 border-line-strong bg-card px-4 py-3 active:translate-y-1">
      <MapIcon size={28} className="shrink-0 text-primary" />
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <span className={`${isNe ? 'font-story-ne' : 'font-story-en'} text-child-label font-bold text-ink`}>
          {isNe ? 'मेरा अक्षरहरू' : 'My letters'}{numbers && ` · ${isNe ? `तह ${neNum(map.current)}` : `Level ${map.current}`}`}
        </span>
        <span className="flex items-center gap-1" aria-hidden>
          {map.islands.map((i) => (
            <span key={i.n} className={`h-3 flex-1 rounded-full ${
              i.done ? 'bg-leaf' : i.n === map.current ? 'bg-sun ring-2 ring-sun-edge' : 'border-2 border-line-strong'}`} />
          ))}
        </span>
      </span>
    </a>
  )
}
