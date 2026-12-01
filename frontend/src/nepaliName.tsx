import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api } from './api'
import { one, uiLang } from './ui'

// English name first, Nepali filled in (DESIGN.md §6.18). A grown-up types the English name; a
// moment after they stop (or leave the box) the Nepali box gets a suggested Devanagari spelling
// from the server. The suggestion never replaces a Nepali name they typed or changed. No
// suggestion (offline, model down) leaves the box as it was: they type it.

const EN = /^[A-Za-z][A-Za-z ]*$/
const WAIT_MS = 500

export function useNepaliName(en: string, ne: string, setNe: (v: string) => void) {
  const auto = useRef('') // the last suggestion put in the Nepali box
  const asked = useRef(en.trim()) // the English already handled: a name there on mount is left alone
  const neNow = useRef(ne)
  const setNow = useRef(setNe)
  useLayoutEffect(() => { neNow.current = ne; setNow.current = setNe })
  const [pending, setPending] = useState(false)
  const [shown, setShown] = useState('') // auto, for render
  const put = (s: string) => { auto.current = s; setShown(s); setNow.current(s) }

  const ours = () => !neNow.current.trim() || neNow.current.trim() === auto.current

  const suggest = useCallback(async (name: string) => {
    if (name === asked.current) return
    asked.current = name
    setPending(false)
    if (!ours()) return // the grown-up's own spelling
    if (!name || !EN.test(name)) {
      if (auto.current) put('')
      return
    }
    setPending(true)
    try {
      const { ne: s } = await api.nepaliName(name)
      if (asked.current !== name || !ours()) return // English changed meanwhile, or they typed Nepali
      put(s)
    } catch {
      // no suggestion: the box stays for typing
    } finally {
      if (asked.current === name) setPending(false)
    }
  }, [])

  useEffect(() => {
    const t = setTimeout(() => suggest(en.trim()), WAIT_MS)
    return () => clearTimeout(t)
  }, [en, suggest])

  const filled = !!ne.trim() && ne.trim() === shown
  return { pending, filled, onEnglishBlur: () => suggest(en.trim()) }
}

/** Under the Nepali box: writing… while waiting, then that it was filled in and can be fixed.
 * `single`: onboarding, which shows only the interface language. */
export function NepaliNameNote({ pending, filled, single = false }: { pending: boolean; filled: boolean; single?: boolean }) {
  if (!pending && !filled) return null
  if (single) {
    const ne = uiLang() === 'ne'
    return (
      <span className={`mt-1 block text-small text-ink-3 ${ne ? 'font-story-ne' : ''}`} aria-live="polite">
        {pending ? one('नेपालीमा लेख्दै…', 'Writing in Nepali…') : one('आफैं भरियो, मिलेन भने सच्याउनुहोस्।', 'Filled in for you, fix it if needed.')}
      </span>
    )
  }
  return (
    <span className="mt-1 block text-small text-ink-3" aria-live="polite">
      {pending
        ? <><span className="font-story-ne">नेपालीमा लेख्दै…</span> · Writing in Nepali…</>
        : <><span className="font-story-ne">आफैं भरियो, मिलेन भने सच्याउनुहोस्।</span> · Filled in for you, fix it if needed.</>}
    </span>
  )
}
