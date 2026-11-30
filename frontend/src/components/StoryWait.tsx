import { useEffect, useRef, useState } from 'react'
import type { components } from '../api-types'
import { api, type Language } from '../api'
import { PandaLoader } from './RedPanda'
import { UnitChip } from './UnitChip'

type Choice = components['schemas']['ChoiceOut']
type Unit = components['schemas']['UnitOut']

const WARM_UP = 4

/** Letters to warm up with: the ones being learned now, then the newest mastered ones. */
export function warmUpUnits(units: Unit[]): Unit[] {
  const practising = units.filter((u) => u.state === 'practicing')
  const mastered = units.filter((u) => u.state === 'mastered').sort((a, b) => a.streak - b.streak)
  // tricky words and the bare halant have no sound of their own to warm up with
  return [...practising, ...mastered].filter((u) => !u.unit.startsWith('w:') && u.unit !== 'm:्').slice(0, WARM_UP)
}

// The warm-up: tap a letter being learned to hear it ("क, कागको क"). No score, no wrong state.
// Used while a story is written (StoryWait) and as the first step of today's reading (WarmUp).
export function WarmUpTiles({ lang, units }: { lang: Language; units: Unit[] }) {
  const playing = useRef<HTMLAudioElement | null>(null)
  const [tapped, setTapped] = useState<string | null>(null)
  const [broken, setBroken] = useState<Set<string>>(new Set())
  useEffect(() => () => playing.current?.pause(), []) // leaving: stop any letter sound

  const play = (unit: string) => {
    playing.current?.pause()
    const a = new Audio(api.letterAudioUrl(lang, unit))
    a.onerror = () => setBroken((b) => new Set(b).add(unit)) // no sound for it: drop the tile
    playing.current = a
    a.play().catch(() => {})
    setTapped(null)
    requestAnimationFrame(() => setTapped(unit)) // re-trigger the one pulse
  }

  const tiles = warmUpUnits(units).filter((u) => !broken.has(u.unit))
  if (tiles.length === 0) return null
  return (
    <div className="flex flex-wrap justify-center gap-4">
      {tiles.map((u) => (
        <button
          key={u.unit}
          type="button"
          onClick={() => play(u.unit)}
          aria-label={lang === 'ne' ? 'सुन्नुस्' : 'Hear it'}
          className={`rounded-lg p-1 transition-colors duration-150 hover:bg-paper-sunken ${tapped === u.unit ? 'animate-chip-pulse' : ''}`}
        >
          <UnitChip unit={u.unit} state={u.state as 'mastered' | 'practicing'} size="lg" lang={lang} />
        </button>
      ))}
    </div>
  )
}

// DESIGN.md §6.9: while a story is written live. The chosen story's picture and an honest
// line on top; below, the warm-up.
export function StoryWait({ lang, choice, units }: { lang: Language; choice?: Choice | null; units: Unit[] }) {
  const isNe = lang === 'ne'
  const font = isNe ? 'font-story-ne' : 'font-story-en'
  const title = choice ? (isNe ? choice.label_ne : choice.label_en) : null
  return (
    <section className="mx-auto flex w-full max-w-story flex-col items-center gap-6 rounded-lg border border-line bg-card px-6 py-8 text-center">
      {choice && <img src={choice.picture_url} alt="" className="size-40 rounded-lg object-cover" />}
      <p className={`m-0 ${font} text-child-label font-semibold text-ink`}>
        {title ? (isNe ? `कथा लेख्दै: ${title}…` : `Writing your story: ${title}…`) : isNe ? 'तिम्रो कथा लेख्दै…' : 'Writing your story…'}
      </p>
      <PandaLoader label={isNe ? 'कथा लेख्दै' : 'Writing your story'} />
      {warmUpUnits(units).length > 0 && (
        <div className="flex w-full flex-col items-center gap-3 border-t border-line pt-6">
          <p className={`m-0 ${font} text-child-label font-semibold text-ink-2`}>
            {isNe ? 'तयार हुऔँ! अक्षर छोएर सुन्नुस्।' : 'Warm up! Tap a sound to hear it.'}
          </p>
          <WarmUpTiles lang={lang} units={units} />
        </div>
      )}
    </section>
  )
}
