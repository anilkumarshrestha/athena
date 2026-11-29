import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { sfx } from '../sound'

// DESIGN.md §6.25: the story's text as pages that turn, so a child never has to find out that
// there is more below. Pages are measured: every block is laid out once at the real width and
// font, then whole blocks fill each page until the next one would overflow.

const MAX_DOTS = 5 // more pages than this: a filling bar instead of dots
const NAV_H = 88 // the page row (76px next button + its gap): taken from the text when there are pages

// a turn in progress: the leaf shows `from` (next) or `to` (back) on its front face
type Box = { top: number; left: number; width: number; height: number }
type Flip = { from: number; to: number; dir: 'next' | 'back'; box: Box; text: Box }
const FLIP_MS = 700

export function BookPages({
  blocks,
  words,
  layoutKey,
  follow = null,
}: {
  blocks: ReactNode[] // the title, then one per line; never split across pages
  layoutKey: string // changes when the text changes (word colours don't move anything)
  words: number[][] // per block: the story word indices it shows (to follow the reading)
  follow?: number | null // the word being read now (read to me, or the child at the mic)
}) {
  const area = useRef<HTMLDivElement>(null)
  const [pages, setPages] = useState<number[][] | null>(null) // null: measuring
  const [page, setPage] = useState(0)
  const [flip, setFlip] = useState<Flip | null>(null)
  const [room, setRoom] = useState(0) // the text's height while paged, so the picture doesn't jump
  const [size, setSize] = useState('')

  // Re-measure when the blocks or the screen change. Width and window height only: the text's own
  // height changes with the page shown, and measuring on that would loop.
  useEffect(() => {
    const el = area.current?.parentElement
    if (!el) return
    const on = () => setSize(`${Math.round(el.clientWidth)}x${window.innerHeight}`)
    const ro = new ResizeObserver(on)
    ro.observe(el)
    window.addEventListener('resize', on)
    return () => (ro.disconnect(), window.removeEventListener('resize', on))
  }, [])
  useLayoutEffect(() => {
    setPages(null)
    setRoom(0)
    setFlip(null)
  }, [layoutKey, size])
  useLayoutEffect(() => setPage(0), [layoutKey]) // a new story starts on page 1; a rotate keeps the page
  useLayoutEffect(() => {
    if (pages !== null || !area.current) return
    const kids = [...area.current.children] as HTMLElement[]
    const heights = kids.map((k) => k.offsetHeight + parseFloat(getComputedStyle(k).marginBottom || '0'))
    const room = area.current.clientHeight
    const total = heights.reduce((a, b) => a + b, 0)
    if (total <= room + 1) {
      setPages([Array.from({ length: kids.length }, (_, i) => i)])
    } else {
      setRoom(room - NAV_H)
      const fit = Math.max(1, room - NAV_H)
      const out: number[][] = [[]]
      let used = 0
      heights.forEach((h, i) => {
        if (used > 0 && used + h > fit) {
          out.push([])
          used = 0
        }
        out[out.length - 1].push(i)
        used += h
      })
      setPages(out)
    }
  }, [pages, blocks.length])

  const n = pages?.length ?? 1
  const now = Math.min(page, n - 1)
  const go = useCallback(
    (to: number, sound = true) => {
      if (to < 0 || to >= n || to === now) return
      const a = area.current
      // the leaf covers the page from its top (and its spine) to the text's foot: not the page row
      const pageW = (a?.offsetParent as HTMLElement | null)?.clientWidth
      if (a && pageW) setFlip({ from: now, to, dir: to > now ? 'next' : 'back',
        box: { top: 0, left: 0, width: pageW, height: a.offsetTop + a.offsetHeight },
        text: { top: a.offsetTop, left: a.offsetLeft, width: a.offsetWidth, height: a.offsetHeight } })
      setPage(to)
      if (sound) sfx.flip()
    },
    [n, now],
  )

  // The reading turns the page by itself when the word being read is on the next one.
  const pageOf = useCallback(
    (w: number) => pages?.findIndex((p) => p.some((b) => words[b]?.includes(w))) ?? -1,
    [pages, words],
  )
  useEffect(() => {
    if (follow == null) return
    const p = pageOf(follow)
    if (p >= 0 && p !== now) go(p, false) // quiet: the mic may be open
  }, [follow, pageOf, now, go])

  // Arrow keys, for laptops.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return
      if (e.key === 'ArrowRight') go(now + 1)
      if (e.key === 'ArrowLeft') go(now - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, now])

  // Swipe left/right on touch screens (a tap on a word is not a swipe).
  const start = useRef<{ x: number; y: number } | null>(null)
  const onDown = (e: React.PointerEvent) => (start.current = { x: e.clientX, y: e.clientY })
  const onUp = (e: React.PointerEvent) => {
    const s = start.current
    start.current = null
    if (!s) return
    const dx = e.clientX - s.x
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(e.clientY - s.y)) go(dx < 0 ? now + 1 : now - 1)
  }

  // a turn ends when the leaf lands (or a little after, if the browser skipped the animation)
  useEffect(() => {
    if (!flip) return
    const t = setTimeout(() => setFlip(null), FLIP_MS + 150)
    return () => clearTimeout(t)
  }, [flip])

  // under the leaf: going on, the new page is already there; going back, the old one until covered
  const under = flip?.dir === 'back' ? flip.from : now
  const shown = pages ? pages[under] ?? [] : blocks.map((_, i) => i)
  const last = shown.flatMap((b) => words[b] ?? [])
  const atEnd = follow != null && last.length > 0 && follow === Math.max(...last) && now < n - 1
  const lonely = pages !== null && shown.length === 1 && n > 1 // one block taller than a page

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={area}
        key={pages === null ? 'measure' : under}
        onPointerDown={onDown}
        onPointerUp={onUp}
        style={room ? { height: room, flex: 'none' } : undefined}
        className={`min-h-0 flex-1 ${lonely ? 'overflow-y-auto' : 'overflow-hidden'} ${pages === null ? 'invisible' : ''}`}
      >
        {shown.map((b) => (
          <div key={b}>{blocks[b]}</div>
        ))}
      </div>
      {flip && pages && (
        // The leaf (DESIGN §6.25): positioned on the page (the nearest positioned box), turning round
        // its left edge. Front: the page being turned; back: plain paper. Not clickable, not read out.
        <div aria-hidden className="pointer-events-none absolute z-20 perspective-distant"
          style={{ top: flip.box.top, left: flip.box.left, width: flip.box.width, height: flip.box.height }}>
          <div className="absolute inset-0 animate-leaf-cast bg-linear-to-r from-ink/20 to-transparent" />
          <div className={`book-leaf absolute inset-0 ${flip.dir === 'next' ? 'animate-leaf-next' : 'animate-leaf-back'}`}
            onAnimationEnd={(e) => e.target === e.currentTarget && setFlip(null)} /* the leaf's own turn, not a face's fade */>
            <div className="leaf-face overflow-hidden bg-page">
              <div className="absolute" style={{ top: flip.text.top, left: flip.text.left, width: flip.text.width }}>
                {(pages[flip.dir === 'next' ? flip.from : flip.to] ?? []).map((b) => <div key={b}>{blocks[b]}</div>)}
              </div>
              <div className="absolute inset-0 animate-leaf-shade bg-linear-to-l from-ink/25 to-transparent" />
            </div>
            <div className={`leaf-face leaf-back-face bg-page ${flip.dir === 'next' ? 'animate-leaf-land' : 'animate-leaf-lift'}`}>
              <div className="absolute inset-0 bg-linear-to-l from-ink/10 to-transparent" />
            </div>
          </div>
        </div>
      )}
      {n > 1 && (
        <nav aria-label="Pages" className="flex shrink-0 items-center justify-between gap-3 pt-3">
          <button
            type="button"
            data-tap="none"
            onClick={() => go(now - 1)}
            aria-label="Previous page"
            className={`flex size-tap shrink-0 items-center justify-center rounded-full border-2 border-b-4 border-line bg-card text-ink active:translate-y-1 ${now === 0 ? 'invisible' : ''}`}
          >
            <ArrowLeft size={28} strokeWidth={2.25} />
          </button>
          {n > MAX_DOTS ? (
            // many pages: a bar that fills, so the buttons keep their size on a phone
            <div role="img" aria-label={`Page ${now + 1} of ${n}`} className="h-3 min-w-0 flex-1 overflow-hidden rounded-full border-2 border-line bg-paper-sunken">
              <div className="h-full rounded-full bg-leaf transition-[width] duration-300" style={{ width: `${((now + 1) / n) * 100}%` }} />
            </div>
          ) : (
          <ol className="m-0 flex min-w-0 list-none items-center gap-1.5 p-0" aria-label={`Page ${now + 1} of ${n}`}>
            {Array.from({ length: n }, (_, i) => (
              <li
                key={i}
                className={`flex size-5 shrink-0 items-center justify-center rounded-full ${
                  i < now ? 'bg-leaf text-on-primary' : i === now ? 'bg-card ring-3 ring-sun' : 'border-2 border-dashed border-line-strong'
                }`}
              >
                {i < now && <Check size={12} strokeWidth={3} />}
              </li>
            ))}
          </ol>
          )}
          <button
            type="button"
            data-tap="none"
            onClick={() => go(now + 1)}
            aria-label="Next page"
            className={`flex size-tap-core shrink-0 items-center justify-center rounded-full border-2 border-b-4 border-primary-hover bg-primary text-on-primary active:translate-y-1 ${now === n - 1 ? 'invisible' : ''} ${atEnd ? 'animate-quest-pulse' : ''}`}
          >
            <ArrowRight size={34} strokeWidth={2.5} />
          </button>
        </nav>
      )}
    </div>
  )
}
