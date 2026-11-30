import { Mic, Square } from 'lucide-react'
import { Fragment, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { DisplayWord, Language } from '../api'
import { usePageTurn } from '../hooks/usePageTurn'
import { BookPages } from './BookPages'
import { PandaLoader } from './RedPanda'
import { WordToken, type Outcome } from './WordToken'

// A shown word can cover several reference words (म्याउँ-म्याउँ): show the worst.
const SEVERITY: Outcome[] = ['pending', 'correct', 'self_corrected', 'substituted', 'omitted']
function worst(indices: number[], outcomes?: Map<number, Outcome>): Outcome {
  if (!outcomes) return 'pending'
  return indices.reduce<Outcome>((acc, i) => {
    const o = outcomes.get(i) ?? 'pending'
    return SEVERITY.indexOf(o) > SEVERITY.indexOf(acc) ? o : acc
  }, 'pending')
}

export function StoryCard({
  lang,
  title,
  sentences,
  imageUrl,
  imageStatus,
  display,
  outcomes,
  wordPractice = false,
  onWordTap,
  selectedWord = null,
  wordPopover,
  onDismiss,
  live,
  footer,
  fit = false,
  overlay,
  banner,
  onPageTurn,
}: {
  lang: Language
  title?: string
  sentences?: string[]
  imageUrl?: string | null
  imageStatus?: string
  display?: DisplayWord[][]
  outcomes?: Map<number, Outcome>
  wordPractice?: boolean // last-resort fallback: separate words, not a sentence
  onWordTap?: (index: number) => void // re-teach: hear / see parts / try again
  selectedWord?: number | null // highlighted word (first reference index)
  wordPopover?: ReactNode // floats above the selected word
  onDismiss?: () => void // Escape / tap outside
  live?: { heard: Set<number>; next: number | null } // follow-along while reading aloud
  footer?: ReactNode
  /** Full page (DESIGN §7 Story): picture edge to edge on top, text on a sheet below, footer pinned.
   * The picture gives way to the text; only when it is at its smallest does the text scroll. */
  fit?: boolean
  overlay?: ReactNode // fit: floats over the top of the picture (back, info)
  banner?: ReactNode // fit: floats over the bottom of the picture (praise)
  onPageTurn?: (firstWord: number | null) => void // fit: the child turned the page (not the reading)
}) {
  const card = useRef<HTMLElement>(null)
  const lines: DisplayWord[][] | undefined =
    (display?.length ? display : undefined) ??
    sentences?.map((s) => s.split(/\s+/).filter(Boolean).map((text) => ({ text, indices: [] })))

  // the open book: picture page | text page, on wide landscape screens (DESIGN §6.5)
  const wide = useMedia('(min-width: 768px) and (orientation: landscape)')
  // the page turn (§6.25): the text page swings over the picture page
  const textPage = useRef<HTMLDivElement>(null)
  const picturePage = useRef<HTMLDivElement>(null)
  const { onTurn, leaf } = usePageTurn(card, textPage, picturePage)

  const heading = title && (
    <h1 className={`${fit ? 'mb-2' : 'mb-4'} text-child-title font-semibold ${lang === 'ne' ? 'font-story-ne' : 'font-story-en'}`}>
      {title}
    </h1>
  )
  const lineNodes = (lines ?? []).map((line, i) => (
          <p key={i} className={`story-spacing ${fit && wide && imageUrl ? 'text-story-md lg:text-story-lg' : 'text-story-md md:text-story-lg lg:text-story-xl'} ${wordPractice ? 'm-0 flex flex-wrap gap-x-8 gap-y-2' : 'm-0'}`}>
            {line.map((w, j) => (
              // Real space text nodes: word-spacing needs them to act on.
              <Fragment key={j}>
                {j > 0 && ' '}
                <WordToken
                  text={w.text}
                  lang={lang}
                  outcome={
                    outcomes
                      ? worst(w.indices, outcomes)
                      : live && w.indices.length && w.indices.every((i) => live.heard.has(i))
                        ? 'correct' // heard just now (live guide; final scoring comes after)
                        : 'pending'
                  }
                  active={!outcomes && live?.next != null && w.indices.includes(live.next)}
                  dataWord={w.indices[0]}
                  selected={selectedWord !== null && w.indices.includes(selectedWord)}
                  onTap={onWordTap && w.indices.length ? () => onWordTap(w.indices[0]) : undefined}
                />
              </Fragment>
            ))}
          </p>
  ))
  const words = lines ? (
    <>
      {heading}
      <div className="story-spacing text-story-md md:text-story-lg lg:text-story-xl">{lineNodes}</div>
    </>
  ) : (
    <div className="flex min-h-48 items-center justify-center">
      <PandaLoader label="Writing your story" />
    </div>
  )
  const picture = imageUrl ? (
    <img src={imageUrl} alt="" className={`size-full ${fit ? 'object-contain' : 'object-cover'}`} />
  ) : imageStatus === 'failed' || imageStatus === 'off' ? null : (
    <PandaLoader label="Drawing the picture" />
  )
  const popover = wordPopover && selectedWord !== null && (
    <WordPopover card={card} word={selectedWord} onDismiss={onDismiss}>
      {wordPopover}
    </WordPopover>
  )

  // fit: the text as turning pages (§6.25), never a scroll
  const book = lines ? (
    <BookPages
      blocks={[...(heading ? [heading] : []), ...lineNodes]}
      words={[...(heading ? [[]] : []), ...lines.map((l) => l.flatMap((w) => w.indices))]}
      layoutKey={`${wide}|${title ?? ''}|${lines.map((l) => l.map((w) => w.text).join(' ')).join('|')}`}
      follow={live?.next ?? null}
      onTurn={onTurn}
      onUserTurn={onPageTurn}
    />
  ) : (
    words
  )

  if (fit && wide && picture)
    return (
      // the open book on its cover (DESIGN §6.25): picture page | text page, paper with stacked edges
      <article ref={card} className="relative flex h-full min-h-0 flex-row bg-book-cover p-3">
        <div ref={picturePage} className="page-edges-left relative flex w-1/2 min-w-0 items-center justify-center overflow-hidden rounded-l-lg bg-page p-6">
          {picture}
          <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-linear-to-l from-ink/10 to-transparent" />
          {banner && <div className="absolute inset-x-0 bottom-8 flex justify-center px-4">{banner}</div>}
        </div>
        {overlay}
        {/* the right page: the spine's shadow on its left edge; the leaf turns from here */}
        <div ref={textPage} className="page-edges-right relative z-10 flex w-1/2 min-w-0 flex-col rounded-r-lg border-l border-page-edge bg-page">
          <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-linear-to-r from-ink/10 to-transparent" />
          <div className="flex min-h-0 flex-1 flex-col px-8 pt-tap-core">
            <div className="mx-auto flex min-h-0 w-full max-w-story flex-1 flex-col">{book}</div>
          </div>
          <div className="mx-auto flex w-full max-w-story shrink-0 flex-col items-center gap-1 px-4 pb-4 pt-3">{footer}</div>
        </div>
        {leaf}
        {popover}
      </article>
    )

  if (fit)
    return (
      <article ref={card} className="relative flex h-full min-h-0 flex-col bg-paper">
        {/* the picture takes what the text leaves, never less than a strip; no picture (off or
            failed): no empty box either, the text page takes the screen below the top row */}
        {picture && (
          <div className="relative flex min-h-28 flex-1 basis-0 items-center justify-center overflow-hidden">
            {picture}
            {banner && <div className="absolute inset-x-0 bottom-8 flex justify-center px-4">{banner}</div>}
          </div>
        )}
        {overlay}
        <div ref={textPage} className={`relative z-10 flex min-h-0 flex-col bg-page ${picture ? '-mt-5 max-h-2/3 rounded-t-xl border-t-2 border-page-edge' : 'flex-1 pt-tap-core'}`}>
          {!picture && banner && <div className="flex shrink-0 justify-center px-4 pt-2">{banner}</div>}
          <div className={`flex min-h-0 flex-col px-5 pt-5 ${picture ? '' : 'flex-1'}`}>
            <div className="mx-auto flex min-h-0 w-full max-w-story flex-1 flex-col">{book}</div>
          </div>
          <div className="mx-auto flex w-full max-w-story shrink-0 flex-col items-center gap-1 px-4 pb-4 pt-3">{footer}</div>
        </div>
        {leaf}
        {popover}
      </article>
    )

  return (
    <article ref={card} className="relative mx-auto w-full max-w-story rounded-xl border-2 border-sky bg-card">
      <span className="absolute left-4 top-4 z-10 rounded-full bg-sun px-3 py-1 text-caption font-semibold text-on-sun">
        {lang === 'ne' ? 'ने' : 'EN'}
      </span>

      {picture && (
        <div className="flex aspect-4/3 items-center justify-center overflow-hidden rounded-t-xl bg-sky-soft">
          {picture}
        </div>
      )}

      <div className={picture ? 'p-8' : 'px-8 pb-8 pt-16'}>{words}</div>

      <div className="relative flex items-center justify-center px-4 pb-8 sm:px-8">{footer}</div>

      {popover}
    </article>
  )
}

const GAP = 12 // space between word and popover
const EDGE = 8 // keep clear of the card edge

// Floats above the selected word (below if there is no room), arrow pointing at it.
function WordPopover({
  card,
  word,
  onDismiss,
  children,
}: {
  card: React.RefObject<HTMLElement | null>
  word: number
  onDismiss?: () => void
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number; arrow: number; below: boolean } | null>(null)

  const place = useCallback(() => {
    const c = card.current
    const b = box.current
    const w = c?.querySelector<HTMLElement>(`[data-word="${word}"]`)
    if (!c || !b || !w) return
    const cr = c.getBoundingClientRect()
    const wr = w.getBoundingClientRect()
    const cx = wr.left + wr.width / 2 - cr.left
    const left = Math.min(Math.max(cx - b.offsetWidth / 2, EDGE), cr.width - b.offsetWidth - EDGE)
    const below = wr.top - b.offsetHeight - GAP < 0
    const top = below ? wr.bottom - cr.top + GAP : wr.top - cr.top - b.offsetHeight - GAP
    const arrow = Math.min(Math.max(cx - left, 20), b.offsetWidth - 20)
    setPos({ left, top, arrow, below })
  }, [card, word])

  useLayoutEffect(place, [place])
  useEffect(() => {
    // Content grows as help loads (picture, parts): re-place when it does.
    const ro = new ResizeObserver(place)
    if (box.current) ro.observe(box.current)
    window.addEventListener('resize', place)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [place])

  useEffect(() => {
    if (pos) box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [pos?.below, word]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onDismiss?.()
    const down = (e: PointerEvent) => {
      const t = e.target as HTMLElement
      if (!box.current?.contains(t) && !t.closest('[data-word]')) onDismiss?.()
    }
    document.addEventListener('keydown', key)
    document.addEventListener('pointerdown', down)
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('pointerdown', down)
    }
  }, [onDismiss])

  return (
    <div
      ref={box}
      role="dialog"
      aria-label="Word help"
      style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' }}
      className="absolute z-20 w-80 max-w-[calc(100%-1rem)] rounded-2xl border-2 border-primary bg-card p-4 shadow-float"
    >
      {children}
      <span
        aria-hidden
        style={{ left: (pos?.arrow ?? 0) - 8 }}
        className={`absolute size-4 rotate-45 border-primary bg-card ${
          pos?.below ? '-top-2.5 border-l-2 border-t-2' : '-bottom-2.5 border-b-2 border-r-2'
        }`}
      />
    </div>
  )
}

export type RecordState = 'idle' | 'recording' | 'checking'

export function RecordButton({
  state = 'idle',
  disabled,
  invite,
  onClick,
}: {
  state?: RecordState
  disabled?: boolean
  invite?: boolean // the child's turn: pulse the idle mic (DESIGN.md §4)
  onClick?: () => void
}) {
  const label = state === 'recording' ? 'Stop reading' : state === 'checking' ? 'Checking' : 'Read aloud'
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || state === 'checking'}
      aria-label={label}
      data-tap="none" // its own start/stop click (sound.ts)
      className="flex size-tap-core items-center justify-center rounded-full border-b-4 border-leaf-edge sm:size-24 bg-leaf text-on-primary transition-colors duration-150 hover:bg-leaf-edge active:translate-y-1 active:border-b-0 disabled:border-ink-3 disabled:bg-ink-4"
      // §4: slow 1.6s ring pulse while listening, and on the idle mic when it is the child's turn
      style={state === 'recording' || (invite && state === 'idle' && !disabled) ? { animation: 'ring-pulse 1.6s ease-out infinite' } : undefined}
    >
      {state === 'recording' ? (
        <Square size={36} strokeWidth={1.75} fill="currentColor" />
      ) : (
        <Mic size={40} strokeWidth={1.75} />
      )}
    </button>
  )
}


/** true while the media query matches (the open book on wide landscape screens) */
function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const m = window.matchMedia(query)
    const change = () => setOn(m.matches)
    m.addEventListener('change', change)
    return () => m.removeEventListener('change', change)
  }, [query])
  return on
}
