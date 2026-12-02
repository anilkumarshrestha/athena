import { useEffect } from 'react'
import type { Language } from './api'
import { isMicOpen, tapEchoMs } from './sound'

// The buddy speaks every child instruction (UX_AUDIT §7, P3): voice first, then picture, then
// text. Fixed lines only (athena/phrases.py). One voice at a time: a new line stops the last.
// Speech is not an effect, so the "sounds" toggle doesn't mute it (DESIGN.md §4 Sound); it never
// plays into an open microphone.

export type PhraseKey =
  | 'ob_hello' | 'ob_name' | 'ob_avatar' | 'ob_gender' | 'ob_age' | 'ob_languages' | 'ob_animal'
  | 'ob_food' | 'ob_activity' | 'ob_friends' | 'ob_setting' | 'ob_goal' | 'ob_done'
  | 'who_reading' | 'which_story' | 'listen_tap' | 'bigger_stories' | 'new_letters' | 'practise_these'
  | 'limit_read' | 'limit_play' | 'clap_intro' | 'your_turn' | 'read_turn' | 'listen_first'
  | 'maths_well_done' | 'maths_bigger' | 'maths_am_i_right' | 'maths_cat_right' | 'maths_cat_wrong' | 'maths_count_see'
  | 'teach_hello' | 'teach_not_this' | 'teach_done' | 'teach_tap'
  | 'today_go' | 'warm_up' | 'done_today' | 'quest_locked' | 'play_title' | 'stop_up' | 'q_title' | 'look_back'

export const phraseUrl = (lang: Language, key: PhraseKey) => `/api/phrase/${lang}/${key}`
export const levelUpUrl = (lang: Language, n: number) => `/api/phrase/${lang}/level_up?n=${n}`
export const myAnswerUrl = (lang: Language, n: number) => `/api/phrase/${lang}/my_answer?n=${n}`
export const learnerPhraseUrl = (learnerId: string, lang: Language, key: 'greet' | 'teach_first') =>
  `/api/learners/${learnerId}/phrase/${lang}/${key}`

let current: HTMLAudioElement | null = null

/** Say one fixed line (or queue several: each waits for the last). Resolves when done. */
export function say(...urls: string[]): Promise<void> {
  current?.pause()
  if (isMicOpen() || urls.length === 0) return Promise.resolve()
  const [url, ...rest] = urls
  const a = new Audio(url)
  current = a
  return new Promise((resolve) => {
    const next = () => {
      if (current !== a) return resolve() // interrupted by a newer line
      resolve(rest.length ? say(...rest) : undefined)
    }
    a.onended = next
    a.onerror = () => resolve()
    // Before the first tap a browser may block sound: then the replay button is the way in.
    const start = () => (current === a ? a.play().catch(() => resolve()) : resolve())
    const wait = tapEchoMs() // not on top of the tap that asked for it
    if (wait > 0) setTimeout(start, wait)
    else start()
  })
}

export function hush(): void {
  current?.pause()
  current = null
}

/** Speak a line when a screen (or a step) appears; stop it when it goes. */
export function useSayOnShow(...urls: (string | null | undefined | false)[]): void {
  const key = urls.filter(Boolean).join('|')
  useEffect(() => {
    if (!key) return
    const t = setTimeout(() => say(...key.split('|')), 250) // after the tap's own sound
    return () => {
      clearTimeout(t)
      hush()
    }
  }, [key])
}
