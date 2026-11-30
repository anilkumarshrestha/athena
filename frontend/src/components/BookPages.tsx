import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { sfx } from '../sound'

// DESIGN.md §6.25: the story's text as pages that turn, so a child never has to find out that
// there is more below. Pages are measured: every block is laid out once at the real width and
// font, then whole blocks fill each page until the next one would overflow.

const MAX_DOTS = 5 // more pages than this: a filling bar instead of dots
const NAV_H = 88 // the page row (76px next button + its gap): taken from the text when there are pages

export type TurnDir = 'next' | 'back'

export function BookPages({
  blocks,
  words,
  layoutKey,
  follow = null,
  onTurn,
  onUserTurn,
}: {
  blocks: ReactNode[] // the title, then one per line; never split across pages
  layoutKey: string // changes when the text changes (word colours don't move anything)
  words: number[][] // per block: the story word indices it shows (to follow the reading)
  follow?: number | null // the word being read now (read to me, or the child at the mic)
  /** the page is turning: the book animates it (usePageTurn), calling commit to change the page */
  onTurn?: (dir: TurnDir, commit: () => void) => void
  /** the child turned the page (a tap, swipe or key; not the reading): the new page's first word */
  onUserTurn?: (firstWord: number | null) => void
}) {
  const area = useRef<HTMLDivElement>(null)
  const [pages, setPages] = useState<number[][] | null>(null) // null: measuring
  const [page, setPage] = useState(0)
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
      if (sound) sfx.flip()
      if (sound && onUserTurn) {
        const ws = (pages?.[to] ?? []).flatMap((b) => words[b] ?? [])
        onUserTurn(ws.length ? Math.min(...ws) : null)
      }
      const commit = () => setPage(to)
      if (onTurn) onTurn(to > now ? 'next' : 'back', commit)
      else commit()
    },
    [n, now, onTurn, onUserTurn, pages, words],
  )

  // The reading turns the page by itself when the word being read is on the next one.
  const pageOf = useCallback(
    (w: number) => pages?.findIndex((p) => p.some((b) => words[b]?.includes(w))) ?? -1,
    [pages, words],
  )
  useEffect(() => {
    if (follow == null) return
    const p = pageOf(follow)
    if (p < 0 || p === now) return
    const t = requestAnimationFrame(() => go(p, false)) // quiet: the mic may be open; out of the effect
    return () => cancelAnimationFrame(t)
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

  const shown = pages ? pages[now] ?? [] : blocks.map((_, i) => i)
  const last = shown.flatMap((b) => words[b] ?? [])
  const atEnd = follow != null && last.length > 0 && follow === Math.max(...last) && now < n - 1
  const lonely = pages !== null && shown.length === 1 && n > 1 // one block taller than a page

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={area}
        key={pages === null ? 'measure' : now}
        onPointerDown={onDown}
        onPointerUp={onUp}
        style={room ? { height: room, flex: 'none' } : undefined}
        className={`min-h-0 flex-1 ${lonely ? 'overflow-y-auto' : 'overflow-hidden'} ${pages === null ? 'invisible' : ''}`}
      >
        {shown.map((b) => (
          <div key={b}>{blocks[b]}</div>
        ))}
      </div>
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
