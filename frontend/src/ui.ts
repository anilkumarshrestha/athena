// Interface language for labels around the reading (not the stories, letters or anything the
// child reads). English by default: most visitors and judges read English. One language at a
// time, never "ने · EN" side by side. Chosen on the landing page, the learner screen, the
// grown-ups page or onboarding's top switch, remembered in this browser (per-viewer convenience only).

export type UiLang = 'en' | 'ne'
const KEY = 'athena.uiLang'
const EVENT = 'athena-ui-lang'

export function uiLang(): UiLang {
  try {
    return localStorage.getItem(KEY) === 'ne' ? 'ne' : 'en'
  } catch {
    return 'en'
  }
}

export function setUiLang(l: UiLang): void {
  try {
    localStorage.setItem(KEY, l)
  } catch {
    /* not remembered: still switches for this page */
  }
  dispatchEvent(new CustomEvent(EVENT, { detail: l }))
}

export function onUiLang(fn: (l: UiLang) => void): () => void {
  const h = (e: Event) => fn((e as CustomEvent<UiLang>).detail)
  addEventListener(EVENT, h)
  return () => removeEventListener(EVENT, h)
}

/** A label in the interface language: the Nepali string or the English one, never both. */
export function bi(ne: string, en: string): string {
  return uiLang() === 'en' ? en : ne
}

/** A child's name in the interface language's script (the other script when one is missing). */
export function nameIn(n: Record<string, string | undefined | null>): string {
  return bi(n.ne || n.en || '', n.en || n.ne || '')
}
