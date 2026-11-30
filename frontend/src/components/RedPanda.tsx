import type { CSSProperties } from 'react'

// DESIGN.md §6.27: the red panda (हाब्रे), Athena's mascot for waiting and greeting, drawn in the
// avatars' flat style (ink outlines, rust fur, cream face, coral cheeks). Built from parts so CSS
// can move each round its own point; no image file, so it shows before anything has loaded.

export type PandaMood = 'thinking' | 'cheering' | 'waving' | 'sleeping'

const SIZE = { sm: 'size-14', md: 'size-30', lg: 'size-45' } as const

/** a part that moves round (x, y) in the drawing's own coordinates */
const move = (animation: string, x: number, y: number): CSSProperties => ({
  animation,
  transformOrigin: `${x}px ${y}px`,
  transformBox: 'view-box',
})

const ARM = 'fill-panda-dark stroke-ink'

export function RedPanda({ mood = 'thinking', size = 'md', label }: { mood?: PandaMood; size?: keyof typeof SIZE; label?: string }) {
  const think = mood === 'thinking'
  const cheer = mood === 'cheering'
  const wave = mood === 'waving'
  const sleep = mood === 'sleeping'
  const whole = cheer ? move('panda-hop 0.9s ease-in-out infinite', 100, 196)
    : wave ? move('panda-sway 1.6s ease-in-out infinite', 100, 196)
    : sleep ? move('panda-breathe 3.2s ease-in-out infinite', 100, 196) : undefined
  const head = think ? move('panda-tilt 3s ease-in-out infinite', 100, 118)
    : sleep ? move('panda-doze 3.2s ease-in-out infinite', 100, 118) : undefined
  const armL = cheer ? move('panda-arm-up-l 0.9s ease-in-out infinite', 68, 130) : undefined
  const armR = think ? move('panda-chin 3s ease-in-out infinite', 132, 130)
    : cheer ? move('panda-arm-up-r 0.9s ease-in-out infinite', 132, 130)
    : wave ? move('panda-wave 0.7s ease-in-out infinite', 132, 130) : undefined
  const tail = move(`panda-tail ${cheer ? '0.9s' : '2.6s'} ease-in-out infinite`, 128, 172)

  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={label ?? `Red panda ${mood}`} className={`${SIZE[size]} shrink-0 overflow-visible`}>
      <g style={whole}>
        {/* tail: ink outline, rust, dark rings (a dashed stroke over the same curve) */}
        <g style={tail}>
          <path d="M128 172 C 170 178, 190 148, 176 112" fill="none" strokeLinecap="round" className="stroke-ink" strokeWidth={30} />
          <path d="M128 172 C 170 178, 190 148, 176 112" fill="none" strokeLinecap="round" className="stroke-panda-fur" strokeWidth={24} />
          <path d="M128 172 C 170 178, 190 148, 176 112" fill="none" className="stroke-panda-dark" strokeWidth={24} strokeDasharray="9 11" />
        </g>
        {/* body, dark belly and legs, feet */}
        <ellipse cx={100} cy={152} rx={40} ry={36} className="fill-panda-fur stroke-ink" strokeWidth={3} />
        <ellipse cx={100} cy={168} rx={27} ry={20} className="fill-panda-dark" />
        <ellipse cx={82} cy={189} rx={13} ry={8} className="fill-panda-dark stroke-ink" strokeWidth={3} />
        <ellipse cx={118} cy={189} rx={13} ry={8} className="fill-panda-dark stroke-ink" strokeWidth={3} />
        {/* head */}
        <g style={head}>
          <path d="M46 72 L58 28 L90 52 Z" strokeLinejoin="round" className="fill-panda-fur stroke-ink" strokeWidth={3} />
          <path d="M55 62 L61 40 L77 53 Z" strokeLinejoin="round" className="fill-panda-cream" />
          <path d="M154 72 L142 28 L110 52 Z" strokeLinejoin="round" className="fill-panda-fur stroke-ink" strokeWidth={3} />
          <path d="M145 62 L139 40 L123 53 Z" strokeLinejoin="round" className="fill-panda-cream" />
          <ellipse cx={100} cy={84} rx={52} ry={40} className="fill-panda-fur stroke-ink" strokeWidth={3} />
          <ellipse cx={63} cy={97} rx={16} ry={12} className="fill-panda-cream" />
          <ellipse cx={137} cy={97} rx={16} ry={12} className="fill-panda-cream" />
          <ellipse cx={100} cy={101} rx={20} ry={15} className="fill-panda-cream" />
          <ellipse cx={82} cy={63} rx={7} ry={4} className="fill-panda-cream" />
          <ellipse cx={118} cy={63} rx={7} ry={4} className="fill-panda-cream" />
          <ellipse cx={82} cy={87} rx={10} ry={13} className="fill-panda-dark" />
          <ellipse cx={118} cy={87} rx={10} ry={13} className="fill-panda-dark" />
          {sleep ? (
            <>
              <path d="M75 85 Q82 91 89 85" fill="none" strokeLinecap="round" className="stroke-ink" strokeWidth={3} />
              <path d="M111 85 Q118 91 125 85" fill="none" strokeLinecap="round" className="stroke-ink" strokeWidth={3} />
            </>
          ) : (
            <>
              <circle cx={82} cy={83} r={6} className="fill-ink" />
              <circle cx={84} cy={81} r={2} className="fill-card" />
              <circle cx={118} cy={83} r={6} className="fill-ink" />
              <circle cx={120} cy={81} r={2} className="fill-card" />
            </>
          )}
          <path d="M94 93 Q100 89 106 93 Q100 100 94 93 Z" className="fill-ink" />
          {cheer ? (
            <>
              <path d="M91 102 Q100 117 109 102 Z" strokeLinejoin="round" className="fill-ink stroke-ink" strokeWidth={2} />
              <ellipse cx={100} cy={109} rx={4} ry={2.5} className="fill-coral" />
            </>
          ) : (
            <path d={sleep ? 'M96 104 Q100 106 104 104' : 'M92 103 Q100 110 108 103'} fill="none" strokeLinecap="round" className="stroke-ink" strokeWidth={2.5} />
          )}
          <circle cx={69} cy={101} r={5} className="fill-coral" opacity={0.7} />
          <circle cx={131} cy={101} r={5} className="fill-coral" opacity={0.7} />
        </g>
        {/* arms, in front of the head: they hang from the shoulders; the moods raise them
            (to the chin, overhead, a wave) */}
        <rect x={60} y={124} width={16} height={38} rx={8} className={ARM} strokeWidth={3} style={armL} />
        <rect x={124} y={124} width={16} height={38} rx={8} className={ARM} strokeWidth={3} style={armR} />
      </g>
      {/* thinking: three thought dots rise and fade in turn */}
      {think && [
        [150, 42, 4, 0], [163, 27, 5.5, 0.35], [180, 12, 7, 0.7],
      ].map(([cx, cy, r, delay]) => (
        <circle key={cx} cx={cx} cy={cy} r={r} className="fill-card stroke-ink-3" strokeWidth={2}
          style={{ animation: `panda-think-dot 1.8s ${delay}s ease-in-out infinite both` }} />
      ))}
      {/* sleeping: z z drifting up */}
      {sleep && [
        [146, 48, 16, 0], [160, 34, 22, 1.1],
      ].map(([x, y, fs, delay]) => (
        <text key={x} x={x} y={y} fontSize={fs} fontWeight={700} className="fill-ink-3 font-ui"
          style={{ animation: `panda-z 2.4s ${delay}s ease-out infinite both` }}>z</text>
      ))}
    </svg>
  )
}

/** The thinking red panda with a line under it: the loader on every child screen (§6.27). */
export function PandaLoader({ label, size = 'md' }: { label?: string; size?: keyof typeof SIZE }) {
  return (
    // centred in whatever holds it (a bare padded box put it at the left edge)
    <span role="status" aria-label={label ?? 'Loading'} className="flex w-full flex-col items-center gap-1">
      <RedPanda mood="thinking" size={size} label={label ?? 'Loading'} />
      {label && <span className="text-small text-ink-3">{label}</span>}
    </span>
  )
}
