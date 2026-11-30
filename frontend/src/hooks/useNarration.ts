import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api'

// "Read to me": play the story sentence by sentence and report which word is being spoken,
// from word timings computed on the server. Drives the same highlight as live follow-along.

export type Sentence = { audio_url: string; words: { index: number; start: number; end: number }[] }

/** Where the sentences come from: all at once (the buddy's version in Teach), or one part at a time,
 * so reading starts when the first part is ready, not when the whole story is (a story). */
export type NarrationSource =
  | ((id: string) => Promise<Sentence[]>)
  | { count: number; part: (id: string, i: number) => Promise<Sentence> }

export function useNarration(storyId: string | undefined, source: NarrationSource = api.narration) {
  const [playing, setPlaying] = useState(false)
  const [word, setWord] = useState<number | null>(null)
  const [spoken, setSpoken] = useState<Set<number>>(new Set())
  const audio = useRef<HTMLAudioElement | null>(null)
  const raf = useRef(0)
  const token = useRef(0)
  const wake = useRef<(() => void) | null>(null) // ends the sentence being waited for, on stop

  const stop = useCallback(() => {
    token.current++
    audio.current?.pause()
    wake.current?.()
    cancelAnimationFrame(raf.current)
    setPlaying(false)
    setWord(null)
  }, [])

  // Resolves true when the story was read to the end (false: stopped, failed or replaced).
  // from: the part to start at (a page turned while reading starts reading that page).
  const play = useCallback(
    async (from = 0): Promise<boolean> => {
      if (!storyId) return false
      stop()
      const my = ++token.current
      setPlaying(true)
      setSpoken(new Set())
      // parts on demand: the next one is fetched while this one plays
      let count: number
      let get: (i: number) => Promise<Sentence>
      if (typeof source === 'function') {
        let all: Sentence[]
        try {
          all = await source(storyId)
        } catch {
          if (my === token.current) setPlaying(false)
          return false
        }
        count = all.length
        get = (i) => Promise.resolve(all[i])
      } else {
        count = source.count
        get = (i) => source.part(storyId, i)
      }
      let next: Promise<Sentence> | null = from < count ? get(from) : null
      for (let i = from; i < count; i++) {
        if (my !== token.current) return false
        let s: Sentence | null = null
        try {
          s = await next
        } catch {
          s = null // a part that can't be read aloud is skipped, not the whole story
        }
        next = i + 1 < count ? get(i + 1) : null
        next?.catch(() => {}) // awaited (or skipped) on the next turn
        if (my !== token.current) return false
        if (!s) continue
        const a = new Audio(s.audio_url)
        audio.current = a
        const words = s.words
        const tick = () => {
          const t = a.currentTime
          const w = words.find((x) => t >= x.start && t < x.end + 0.15) ?? null
          if (w) {
            setWord(w.index)
            setSpoken((prev) => (prev.has(w.index) ? prev : new Set(prev).add(w.index)))
          }
          raf.current = requestAnimationFrame(tick)
        }
        await new Promise<void>((resolve) => {
          wake.current = resolve
          a.onended = () => resolve()
          a.onerror = () => resolve()
          a.play().then(() => (raf.current = requestAnimationFrame(tick))).catch(() => resolve())
        })
        wake.current = null
        cancelAnimationFrame(raf.current)
        if (my !== token.current) return false
        setSpoken((prev) => new Set([...prev, ...words.map((x) => x.index)]))
        await new Promise((r) => setTimeout(r, 350)) // breath between sentences
      }
      if (my !== token.current) return false
      setPlaying(false)
      setWord(null)
      return true
    },
    [storyId, stop, source],
  )

  // a new story (or leaving it) stops the old one reading, even on the same screen
  useEffect(() => stop, [storyId, stop])
  return { playing, word, spoken, play, stop }
}
