import { useEffect } from 'react'
import { tap } from '../sound'

// Every tap on the child surface makes a sound (DESIGN.md §4 Sound, §6.10). One listener on the
// document, so no button can forget it: pointer down on any enabled button or link plays `pop`;
// Back / Next / Home (an arrow icon, or data-tap="nav") play the softer `tock`. Opt out with
// data-tap="none" (e.g. the microphone, which has its own start/stop click).
export function useTapSounds(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return
      const el = (e.target as Element | null)?.closest<HTMLElement>('button, a[href], [role="button"], [data-tap]')
      if (!el || el.matches(':disabled, [aria-disabled="true"]')) return
      const mode = el.dataset.tap
      if (mode === 'none') return
      const nav = mode === 'nav' || (mode !== 'choose' && !!el.querySelector('.lucide-arrow-left, .lucide-arrow-right'))
      tap(nav ? 'nav' : 'choose', el)
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [enabled])
}
