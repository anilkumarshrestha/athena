import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { sfx } from '../sound'

// DESIGN.md §6.21: a short, one-shot cheer when the child finishes something well ("Great
// reading!", "Well done!", done for today). The reading buddy pops up from the bottom and hops
// twice while a little confetti falls, then both are gone (about 2.4 s). It plays once on mount (remount with a new key to replay),
// never loops, never
// blocks a tap (pointer-events none) and is hidden from screen readers: the spoken praise is the
// message, this only marks it. Reduced motion: no confetti, the buddy just shows and goes.
// Its sound is the signature `cheer` (DESIGN.md §4), just after the result chime.

const COLORS = ['bg-sun', 'bg-coral', 'bg-leaf', 'bg-sky', 'bg-primary'] as const
const PIECES = 28
const LIFE_MS = 2400
const CHEER_MS = 200 // after the chime that marks the result, so the two do not blur

const reduced = () => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

export function Celebration({ buddyPic }: { buddyPic?: string }) {
  const [on, setOn] = useState(true)
  const still = useMemo(reduced, [])
  // Each piece gets its own place, delay, drift and spin, so the fall looks loose, not a grid.
  const pieces = useMemo(
    () =>
      Array.from({ length: PIECES }, (_, i) => ({
        color: COLORS[i % COLORS.length],
        round: i % 3 === 0,
        style: {
          left: `${(i / PIECES) * 100 + Math.random() * (100 / PIECES)}%`,
          animationDelay: `${Math.round(Math.random() * 400)}ms`,
          '--drift': `${Math.round(Math.random() * 80 - 40)}px`,
          '--spin': `${Math.round(Math.random() * 720 - 360)}deg`,
        } as CSSProperties,
      })),
    [],
  )

  useEffect(() => {
    const t = setTimeout(() => setOn(false), LIFE_MS)
    const c = setTimeout(sfx.cheer, CHEER_MS)
    return () => {
      clearTimeout(t)
      clearTimeout(c)
    }
  }, [])

  if (!on) return null
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {!still &&
        pieces.map((p, i) => (
          <span
            key={i}
            style={p.style}
            className={`absolute -top-4 block animate-confetti-fall ${p.color} ${p.round ? 'size-3 rounded-full' : 'h-4 w-2 rounded-sm'}`}
          />
        ))}
      {buddyPic && (
        <div className={`absolute bottom-8 left-1/2 -translate-x-1/2 ${still ? '' : 'animate-buddy-cheer'}`}>
          <img
            src={buddyPic}
            alt=""
            className="size-28 rounded-full border-4 border-b-8 border-sun-edge bg-card object-cover shadow-float"
          />
        </div>
      )}
    </div>
  )
}
