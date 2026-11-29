import { type CSSProperties, type ReactNode, type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { TurnDir } from '../components/BookPages'

// DESIGN.md §6.25: a story page turns like paper. The whole page (text, page row, reading bar) is
// copied as it looks and swings round the spine. Each face rotates on its own, so no browser
// ever shows text from behind (backface-visibility is not reliable across browsers):
//   front: the page being turned, 0° → 90° (edge on), then hidden
//   back:  the picture page (the new left page), 90° → 0°, landing exactly over the real one
// Going back plays the same turn in reverse. The real page underneath has already changed.

const TURN_MS = 750

type Box = { left: number; top: number; width: number; height: number }
type Turn = { id: number; dir: TurnDir; box: Box; front: HTMLElement; back: HTMLElement | null; under: HTMLElement | null }

/** an exact, inert copy of a page as it looks now, filling its face */
function snapshot(el: HTMLElement): HTMLElement {
  const c = el.cloneNode(true) as HTMLElement
  c.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'))
  c.setAttribute('inert', '')
  Object.assign(c.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', margin: '0', maxHeight: 'none' })
  return c
}

function Face({ node, className, style, children }: { node: HTMLElement | null; className: string; style: CSSProperties; children?: ReactNode }) {
  const el = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const host = el.current
    if (!host || !node) return
    host.prepend(node)
    return () => node.remove()
  }, [node])
  return (
    <div ref={el} className={className} style={style}>
      {children}
    </div>
  )
}

export function usePageTurn(
  book: RefObject<HTMLElement | null>, // the positioned box the leaf is drawn in
  page: RefObject<HTMLElement | null>, // the text page that turns
  picture: RefObject<HTMLElement | null>, // the picture page (wide screens), or none
) {
  const [turn, setTurn] = useState<Turn | null>(null)

  const onTurn = useCallback(
    (dir: TurnDir, commit: () => void) => {
      const b = book.current
      const p = page.current
      if (!b || !p || matchMedia('(prefers-reduced-motion: reduce)').matches) return commit()
      const br = b.getBoundingClientRect()
      const pr = p.getBoundingClientRect()
      const box = { left: pr.left - br.left, top: pr.top - br.top, width: pr.width, height: pr.height }
      const back = picture.current ? snapshot(picture.current) : null
      if (dir === 'next') {
        const front = snapshot(p) // the page as it was
        flushSync(commit) // the next page lies underneath
        setTurn({ id: Date.now(), dir, box, front, back, under: null })
      } else {
        const under = snapshot(p) // the page as it was, until the leaf covers it
        flushSync(commit)
        setTurn({ id: Date.now(), dir, box, front: snapshot(p), back, under })
      }
    },
    [book, page, picture],
  )

  useEffect(() => {
    if (!turn) return
    const t = setTimeout(() => setTurn(null), TURN_MS + 60)
    return () => clearTimeout(t)
  }, [turn])

  const reverse: CSSProperties = turn?.dir === 'back' ? { animationDirection: 'reverse' } : {}
  const leaf = turn && (
    <div key={turn.id} aria-hidden className="pointer-events-none absolute inset-0 z-30">
      {turn.under && <Face node={turn.under} className="absolute overflow-hidden" style={turn.box} />}
      {/* the leaf's shadow passing over the page underneath */}
      <div className="absolute animate-turn-cast bg-linear-to-r from-ink/30 to-transparent" style={{ ...turn.box, ...reverse }} />
      <Face node={turn.front} className="absolute animate-turn-front overflow-hidden bg-page"
        style={{ ...turn.box, transformOrigin: 'left center', ...reverse }}>
        <div className="absolute inset-0 z-10 animate-turn-shade-front bg-linear-to-l from-ink/40 to-transparent" style={reverse} />
      </Face>
      <Face node={turn.back} className="absolute animate-turn-back overflow-hidden bg-page"
        style={{ ...turn.box, left: turn.box.left - turn.box.width, transformOrigin: 'right center', ...reverse }}>
        <div className="absolute inset-0 z-10 animate-turn-shade-back bg-linear-to-r from-ink/40 to-transparent" style={reverse} />
      </Face>
    </div>
  )
  return { onTurn, leaf }
}
