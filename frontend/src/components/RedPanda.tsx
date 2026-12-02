import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react'

// DESIGN.md §6.27: Pip the red panda, Athena's mascot for waiting and greeting, drawn after the
// pose sheet (bright orange, big round eyes, cream face and belly, brown paws, a ringed tail, brows
// floating above the head). Built from parts so CSS can move each round its own point; no image
// file, so it shows before anything has loaded.

export type PandaMood = 'neutral' | 'thinking' | 'waving' | 'cheering' | 'jumping' | 'running' | 'surprise' | 'sleeping'

// The artist's frame-by-frame animations (frontend/public/pip/<Animation>/, joined into one strip
// per animation by scripts/make_pip_sprites.py). A mood with several plays one of them at random.
type Strip = { name: string; frames: number; ms: number }
const STRIPS: Partial<Record<PandaMood, Strip[]>> = {
  thinking: [{ name: 'wait1', frames: 3, ms: 1500 }, { name: 'wait2', frames: 4, ms: 1800 }, { name: 'wait3', frames: 4, ms: 1800 }],
  waving: [{ name: 'wave', frames: 7, ms: 1050 }],
  cheering: [{ name: 'cheer', frames: 7, ms: 1050 }],
  jumping: [{ name: 'jump', frames: 4, ms: 700 }],
  running: [{ name: 'run', frames: 6, ms: 720 }],
  sleeping: [{ name: 'sleep', frames: 4, ms: 2400 }],
  neutral: [{ name: 'sidelook', frames: 3, ms: 2700 }],
}
const stripUrl = (s: Strip) => `/pip/sprites/${s.name}.webp`
// thinking shows on every wait: fetched as soon as the app opens
if (typeof window !== 'undefined') STRIPS.thinking?.forEach((s) => (new Image().src = stripUrl(s)))

const SIZE = { sm: 'size-14', md: 'size-30', lg: 'size-45' } as const

/** a part that moves round (x, y) in the drawing's own coordinates */
const move = (animation: string, x: number, y: number): CSSProperties => ({
  animation,
  transformOrigin: `${x}px ${y}px`,
  transformBox: 'view-box',
})

const LINE = 'stroke-panda-line'
const W = 3.5 // outline width

/** the ringed tail: outline, orange, brown rings (a dashed stroke over the same curve) */
function Tail({ d, width, style }: { d: string; width: number; style?: CSSProperties }) {
  return (
    <g style={style}>
      <path d={d} fill="none" strokeLinecap="round" className={LINE} strokeWidth={width + 7} />
      <path d={d} fill="none" strokeLinecap="round" className="stroke-panda-fur" strokeWidth={width} />
      <path d={d} fill="none" className="stroke-panda-dark" strokeWidth={width} strokeDasharray="13 13" strokeDashoffset={6} />
    </g>
  )
}

function Ear({ cx, cy, rotate }: { cx: number; cy: number; rotate: number }) {
  return (
    <g transform={`rotate(${rotate} ${cx} ${cy})`}>
      <ellipse cx={cx} cy={cy} rx={19} ry={23} className={`fill-panda-cream ${LINE}`} strokeWidth={W} />
      <ellipse cx={cx + 1} cy={cy + 3} rx={11} ry={15} className="fill-panda-dark" />
    </g>
  )
}

/** an open eye: white, a pupil (dx, dy: where it looks; r: how wide), a glint */
function Eye({ cx, dx = 1, dy = 2, r = 6.5, big = false }: { cx: number; dx?: number; dy?: number; r?: number; big?: boolean }) {
  return (
    <>
      <circle cx={cx} cy={80} r={big ? 15 : 13} className={`fill-card ${LINE}`} strokeWidth={3} />
      <circle cx={cx + dx} cy={80 + dy} r={r} className="fill-panda-line" />
      <circle cx={cx + dx + 2} cy={80 + dy - 2.5} r={2.2} className="fill-card" />
    </>
  )
}

const happyEye = (cx: number) => (
  <path d={`M${cx - 12} 84 Q${cx} 72 ${cx + 12} 84`} fill="none" strokeLinecap="round" className={LINE} strokeWidth={4} />
)

function Standing({ mood }: { mood: PandaMood }) {
  const think = mood === 'thinking'
  const cheer = mood === 'cheering'
  const wave = mood === 'waving'
  const surprise = mood === 'surprise'
  const whole = cheer ? move('panda-hop 0.9s ease-in-out infinite', 100, 190)
    : wave ? move('panda-sway 1.6s ease-in-out infinite', 100, 190)
    : move('panda-breathe 3.2s ease-in-out infinite', 100, 190)
  const head = think ? move('panda-tilt 3s ease-in-out infinite', 100, 122) : undefined
  const armL = cheer ? move('panda-arm-up-l 0.9s ease-in-out infinite', 75, 131) : undefined
  const armR = think ? move('panda-chin 3s ease-in-out infinite', 125, 131)
    : cheer ? move('panda-arm-up-r 0.9s ease-in-out infinite', 125, 131)
    : wave ? move('panda-wave 0.7s ease-in-out infinite', 125, 131) : undefined
  const blink = move('panda-blink 4.5s ease-in-out infinite', 100, 80)
  const pupil = { dx: think ? 2 : 1, dy: think ? -5 : 2, r: surprise ? 4.5 : 6.5, big: surprise }
  return (
    <g style={whole}>
      <Tail d="M120 168 C 166 178, 194 140, 174 96" width={33} style={move(`panda-tail ${cheer ? '0.9s' : '2.6s'} ease-in-out infinite`, 120, 168)} />
      {/* body, belly, feet */}
      <ellipse cx={100} cy={152} rx={30} ry={30} className={`fill-panda-fur ${LINE}`} strokeWidth={W} />
      <ellipse cx={100} cy={157} rx={18} ry={19} className="fill-panda-cream" />
      <ellipse cx={86} cy={181} rx={12} ry={8} className={`fill-panda-dark ${LINE}`} strokeWidth={3} />
      <ellipse cx={114} cy={181} rx={12} ry={8} className={`fill-panda-dark ${LINE}`} strokeWidth={3} />
      {/* head */}
      <g style={head}>
        <Ear cx={60} cy={44} rotate={-28} />
        <Ear cx={140} cy={44} rotate={28} />
        <path d="M76 26 Q83 18 90 25" fill="none" strokeLinecap="round" className={LINE} strokeWidth={4.5} />
        <path d="M110 25 Q117 18 124 26" fill="none" strokeLinecap="round" className={LINE} strokeWidth={4.5} />
        <ellipse cx={100} cy={80} rx={50} ry={42} className={`fill-panda-fur ${LINE}`} strokeWidth={W} />
        <ellipse cx={84} cy={52} rx={16} ry={6} transform="rotate(-10 84 52)" className="fill-card" opacity={0.35} />
        <ellipse cx={64} cy={97} rx={17} ry={14} className="fill-panda-cream" />
        <ellipse cx={136} cy={97} rx={17} ry={14} className="fill-panda-cream" />
        <ellipse cx={84} cy={100} rx={5} ry={10} transform="rotate(-18 84 100)" className="fill-panda-shade" />
        <ellipse cx={116} cy={100} rx={5} ry={10} transform="rotate(18 116 100)" className="fill-panda-shade" />
        <ellipse cx={100} cy={104} rx={21} ry={16} className="fill-panda-cream" />
        {/* eyes: happy and closed (cheering), a wink (waving), else open and blinking */}
        {cheer ? (
          <>{happyEye(80)}{happyEye(120)}</>
        ) : (
          <g style={blink}>
            {wave ? happyEye(80) : <Eye cx={80} {...pupil} />}
            <Eye cx={120} {...pupil} />
          </g>
        )}
        <path d="M93 96 Q100 92 107 96 Q100 104 93 96 Z" className="fill-panda-line" />
        {/* mouth */}
        {cheer || wave ? (
          <>
            <path d="M89 104 Q100 122 111 104 Z" strokeLinejoin="round" className={`fill-panda-line ${LINE}`} strokeWidth={2} />
            <ellipse cx={100} cy={113} rx={5} ry={3} className="fill-coral" />
          </>
        ) : surprise ? (
          <>
            <ellipse cx={100} cy={111} rx={4.5} ry={6} className="fill-panda-line" />
            <ellipse cx={100} cy={113} rx={2.5} ry={2.5} className="fill-coral" />
          </>
        ) : think ? (
          <path d="M96 109 Q100 111 104 109" fill="none" strokeLinecap="round" className={LINE} strokeWidth={2.5} />
        ) : (
          <path d="M92 106 Q96 111 100 106 Q104 111 108 106" fill="none" strokeLinecap="round" strokeLinejoin="round" className={LINE} strokeWidth={2.5} />
        )}
      </g>
      {/* arms in front: hang from the shoulders; the moods raise them (chin, overhead, a wave) */}
      <g style={armL}>
        <rect x={68} y={127} width={14} height={30} rx={7} className={`fill-panda-fur ${LINE}`} strokeWidth={3} />
        <ellipse cx={75} cy={157} rx={8} ry={7} className={`fill-panda-dark ${LINE}`} strokeWidth={3} />
      </g>
      <g style={armR}>
        <rect x={118} y={127} width={14} height={30} rx={7} className={`fill-panda-fur ${LINE}`} strokeWidth={3} />
        <ellipse cx={125} cy={157} rx={8} ry={7} className={`fill-panda-dark ${LINE}`} strokeWidth={3} />
      </g>
    </g>
  )
}

/** asleep: lying down, head on its paws, the tail up behind */
function Lying() {
  return (
    <g style={move('panda-breathe 3.2s ease-in-out infinite', 110, 188)}>
      <Tail d="M150 160 C 186 150, 192 106, 168 78" width={31} style={move('panda-tail 3.2s ease-in-out infinite', 150, 160)} />
      <ellipse cx={128} cy={158} rx={44} ry={26} className={`fill-panda-fur ${LINE}`} strokeWidth={W} />
      <ellipse cx={134} cy={166} rx={24} ry={11} className="fill-panda-cream" />
      <ellipse cx={162} cy={180} rx={12} ry={7} className={`fill-panda-dark ${LINE}`} strokeWidth={3} />
      <Ear cx={42} cy={118} rotate={-55} />
      <Ear cx={98} cy={106} rotate={15} />
      <ellipse cx={74} cy={146} rx={44} ry={36} className={`fill-panda-fur ${LINE}`} strokeWidth={W} />
      <ellipse cx={60} cy={122} rx={14} ry={5} transform="rotate(-12 60 122)" className="fill-card" opacity={0.35} />
      <ellipse cx={47} cy={159} rx={14} ry={11} className="fill-panda-cream" />
      <ellipse cx={101} cy={159} rx={14} ry={11} className="fill-panda-cream" />
      <ellipse cx={74} cy={165} rx={17} ry={12} className="fill-panda-cream" />
      <path d="M50 147 Q58 153 66 147" fill="none" strokeLinecap="round" className={LINE} strokeWidth={3.5} />
      <path d="M82 147 Q90 153 98 147" fill="none" strokeLinecap="round" className={LINE} strokeWidth={3.5} />
      <path d="M68 157 Q74 153 80 157 Q74 163 68 157 Z" className="fill-panda-line" />
      <path d="M68 167 Q71 170 74 167 Q77 170 80 167" fill="none" strokeLinecap="round" className={LINE} strokeWidth={2.5} />
      <ellipse cx={74} cy={184} rx={24} ry={8} className={`fill-panda-dark ${LINE}`} strokeWidth={3} />
    </g>
  )
}

/** Pip, frame by frame from the artist's strips; the drawing below shows until the strip has loaded
 * (and for moods without one). Reduced motion: the first frame, still. */
export function RedPanda({ mood = 'thinking', size = 'md', label }: { mood?: PandaMood; size?: keyof typeof SIZE; label?: string }) {
  const options = STRIPS[mood]
  const [strip] = useState(() => (options ? options[Math.floor(Math.random() * options.length)] : null))
  const [ready, setReady] = useState(false)
  const img = useRef<HTMLImageElement>(null)
  useLayoutEffect(() => {
    if (img.current?.complete && img.current.naturalWidth) setReady(true) // already in the cache
  }, [])
  const name = label ?? `Pip the red panda, ${mood}`
  if (!strip) return <PipDrawing mood={mood} size={size} label={name} />
  return (
    <span role="img" aria-label={name} className={`${SIZE[size]} relative block shrink-0 overflow-hidden`}>
      {!ready && <span className="absolute inset-0"><PipDrawing mood={mood} size={size} label={name} /></span>}
      <img
        ref={img}
        src={stripUrl(strip)}
        alt=""
        draggable={false}
        onLoad={() => setReady(true)}
        className={`absolute left-0 top-0 h-full max-w-none select-none ${ready ? '' : 'opacity-0'}`}
        style={{ width: `${strip.frames * 100}%`, animation: `pip-play ${strip.ms}ms steps(${strip.frames}) infinite` }}
      />
    </span>
  )
}

/** the code-drawn Pip: shown while a strip loads, and for surprise (no strip) */
function PipDrawing({ mood, size, label }: { mood: PandaMood; size: keyof typeof SIZE; label: string }) {
  const pose: PandaMood = mood === 'jumping' ? 'cheering' : mood === 'running' ? 'neutral' : mood
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={label} className={`${SIZE[size]} shrink-0 overflow-visible`}>
      {pose === 'sleeping' ? <Lying /> : <Standing mood={pose} />}
      {/* thinking: three thought dots rise and fade in turn */}
      {pose === 'thinking' && [
        [166, 30, 4, 0], [178, 16, 5.5, 0.35], [192, 2, 7, 0.7],
      ].map(([cx, cy, r, delay]) => (
        <circle key={cx} cx={cx} cy={cy} r={r} className="fill-card stroke-ink-3" strokeWidth={2}
          style={{ animation: `panda-think-dot 1.8s ${delay}s ease-in-out infinite both` }} />
      ))}
      {/* surprise: a "!" pops */}
      {pose === 'surprise' && (
        <text x={158} y={50} fontSize={34} fontWeight={800} className="fill-panda-shade font-ui"
          style={move('panda-pop 1.6s ease-out infinite both', 164, 40)}>!</text>
      )}
      {/* sleeping: z z drifting up */}
      {pose === 'sleeping' && [
        [116, 98, 18, 0], [132, 80, 24, 1.1],
      ].map(([x, y, fs, delay]) => (
        <text key={x} x={x} y={y} fontSize={fs} fontWeight={800} className="fill-panda-shade font-ui"
          style={{ animation: `panda-z 2.4s ${delay}s ease-out infinite both` }}>z</text>
      ))}
    </svg>
  )
}

/** Pip thinking, with a line under it: the loader on every child screen (§6.27). */
export function PandaLoader({ label, size = 'md' }: { label?: string; size?: keyof typeof SIZE }) {
  return (
    // centred in whatever holds it (a bare padded box put it at the left edge)
    <span role="status" aria-label={label ?? 'Loading'} className="flex w-full flex-col items-center gap-1">
      <RedPanda mood="thinking" size={size} label={label ?? 'Loading'} />
      {label && <span className="text-small text-ink-3">{label}</span>}
    </span>
  )
}
