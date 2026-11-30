// DESIGN.md §6.14: the world behind the quest path. A cartoon meadow seen from above at an
// isometric angle, drawn in code (flat shapes, theme tokens only, no gradients, no text), as a
// pattern that repeats both ways: it fills the whole map at any width, and scrolls with the path.
// Sparse and muted on purpose: the stops hold the eye. Decorative: aria-hidden, never tappable.

const c = (name: string) => `var(--color-${name})`

/** The meadow: two tiles of different sizes laid over each other, so the repeat is hard to see. */
export function QuestScenery({ topInset = 0 }: { topInset?: number }) {
  return (
    <>
    <svg aria-hidden className="pointer-events-none absolute inset-0 size-full">
      <defs>
        {/* few things, far apart: the levels hold the eye, the world only frames them */}
        <pattern id="quest-ground" width="400" height="420" patternUnits="userSpaceOnUse">
          <Patch x={70} y={80} />
          <Patch x={300} y={300} w={56} />
          <Tufts x={40} y={330} />
        </pattern>
        {/* Nepali homes, five kinds, one at a time near the sides (a phone sees three per tile) */}
        <pattern id="quest-village" width="720" height="2100" patternUnits="userSpaceOnUse">
          <NewariHouse x={60} y={320} />
          <SherpaHouse x={450} y={700} />
          <HillHouse x={300} y={1060} />
          <ModernHouse x={660} y={1480} />
          <TeraiHut x={70} y={1800} />
        </pattern>
        <pattern id="quest-things" width="600" height="900" patternUnits="userSpaceOnUse" x="40" y="0">
          <Tree x={70} y={150} />
          <Pine x={470} y={480} />
          <Pond x={130} y={780} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#quest-ground)" />
      <rect width="100%" height="100%" fill="url(#quest-things)" opacity="0.6" />
      <rect width="100%" height="100%" fill="url(#quest-village)" opacity="0.7" />
    </svg>
    {/* the Himalaya across the top of the map: where the climb ends (sky runs on behind the top bar) */}
    <div className="pointer-events-none absolute inset-x-0 top-0 bg-sky-soft" style={{ height: Math.max(0, topInset - 38) }} />
    <Himalaya className="pointer-events-none absolute inset-x-0 w-full" style={{ top: Math.max(0, topInset - 40), height: HIMALAYA_H }} />
    </>
  )
}

/** The range's height: tall enough on a wide screen that no peak is cut off (viewBox 1200 x 400). */
export const HIMALAYA_H = 'max(360px, 33.34vw)'
/** How far down the range its foot is, as CSS (the end of the path stands there). */
export const HIMALAYA_FOOT = 'max(297px, 27.5vw)'

// --- the Himalaya --------------------------------------------------------------------------------

const BASE = 330 // where the mountains meet the foothills (viewBox units)
type Pt = [number, number]
const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const pts = (p: Pt[]) => p.map((q) => q.map((v) => Math.round(v)).join(',')).join(' ')

/** One peak, lit from the left: a sunlit face and a shadow face split by the ridge, rock below a
 * jagged snowline, bluish snow in the shade. `far` peaks are paler (air between). */
function Peak({ x, y, w, far }: { x: number; y: number; w: number; far?: boolean }) {
  const h = BASE - y
  const A: Pt = [x, y]
  const L: Pt = [x - w, BASE]
  const R: Pt = [x + w, BASE]
  const LS: Pt = [x - w * 0.42, y + h * 0.58] // shoulders: the silhouette is never a plain triangle
  const RS: Pt = [x + w * 0.5, y + h * 0.5]
  const M: Pt = [x + w * 0.12, BASE] // where the ridge meets the ground
  const snow = 0.42 // the snowline, as a share of the way from the top to the shoulders
  const P1 = lerp(A, LS, snow / 0.58)
  const Q = lerp(A, M, snow)
  const P2 = lerp(A, RS, snow / 0.5)
  const drips = (from: Pt, to: Pt, dir: number): Pt[] =>
    [0.2, 0.4, 0.6, 0.8].map((t, k) => {
      const [px, py] = lerp(from, to, t)
      return [px, py + (k % 2 ? 4 : 18 + dir * 4)]
    })
  return (
    <g opacity={far ? 0.45 : 1} strokeLinejoin="round">
      <polygon points={pts([L, LS, A, M])} fill={c('line')} />
      <polygon points={pts([A, RS, R, M])} fill={c('line-strong')} />
      <polygon points={pts([A, P1, ...drips(P1, Q, 1), Q])} fill={c('card')} />
      <polygon points={pts([A, Q, ...drips(Q, P2, -1), P2])} fill={c('paper-sunken')} />
      {/* a few rock creases under the snow */}
      <g stroke={c('ink-4')} strokeWidth="1.5" opacity="0.6" fill="none">
        <polyline points={pts([lerp(Q, M, 0.15), lerp(Q, M, 0.55), lerp(lerp(Q, M, 0.55), R, 0.15)])} />
        <polyline points={pts([lerp(P1, L, 0.2), lerp(lerp(P1, L, 0.2), M, 0.3)])} />
      </g>
      <polyline points={pts([A, Q])} stroke={c('line-strong')} strokeWidth="1.5" fill="none" opacity="0.6" />
      <polygon points={pts([L, LS, A, RS, R])} fill="none" stroke={c('ink-4')} strokeWidth="2" />
    </g>
  )
}

/** The range: paler peaks behind, the great ones in front, foothills meeting the meadow. Wide, and
 * cropped at the sides on a phone (never stretched), so the tallest peak is always in view. */
export function Himalaya({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg aria-hidden viewBox="0 0 1200 400" preserveAspectRatio="xMidYMax slice" className={className} style={style}>
      <rect x="0" y="-2000" width="1200" height={2000 + BASE} fill={c('sky-soft')} />
      <g fill={c('card')} opacity="0.9">
        <ellipse cx="230" cy="70" rx="60" ry="16" /><ellipse cx="262" cy="58" rx="34" ry="18" />
        <ellipse cx="930" cy="48" rx="54" ry="14" /><ellipse cx="960" cy="38" rx="30" ry="15" />
      </g>
      {/* far range */}
      <Peak x={140} y={150} w={200} far />
      <Peak x={470} y={120} w={190} far />
      <Peak x={760} y={110} w={200} far />
      <Peak x={1080} y={140} w={210} far />
      {/* the great peaks */}
      <Peak x={330} y={120} w={230} />
      <Peak x={880} y={100} w={250} />
      <Peak x={600} y={40} w={290} />
      {/* foothills: green, meeting the meadow below */}
      <path d={`M0 400 L0 ${BASE - 8} Q150 ${BASE - 40} 300 ${BASE - 6} T600 ${BASE - 10} T900 ${BASE - 4} T1200 ${BASE - 12} L1200 400 Z`} fill={c('leaf-soft')} />
      <path d={`M0 ${BASE - 8} Q150 ${BASE - 40} 300 ${BASE - 6} T600 ${BASE - 10} T900 ${BASE - 4} T1200 ${BASE - 12}`} fill="none" stroke={c('leaf')} strokeOpacity="0.4" strokeWidth="4" />
    </svg>
  )
}

/** The end of the path, at the foot of the range: a small white stupa with prayer flags. */
export function Summit({ className, style }: { className?: string; style?: React.CSSProperties }) {
  const flags: [number, number, string][] = [[28, 20, 'sky'], [46, 27, 'card'], [64, 31, 'coral'], [82, 31, 'leaf'], [100, 27, 'sun'], [118, 20, 'sky']]
  return (
    <svg aria-hidden viewBox="0 0 160 120" className={`pointer-events-none ${className ?? ''}`} style={style}>
      <g stroke={c('ink-3')} strokeWidth="2" strokeLinejoin="round">
        <ellipse cx="80" cy="104" rx="64" ry="12" fill={c('leaf-edge')} opacity="0.15" stroke="none" />
        {/* prayer flags between two poles, behind the stupa */}
        <line x1="12" y1="12" x2="12" y2="96" strokeWidth="3" />
        <line x1="148" y1="12" x2="148" y2="96" strokeWidth="3" />
        <path d="M12 14 Q80 44 148 14" fill="none" />
        <g strokeWidth="1">
          {flags.map(([x, y, col]) => <polygon key={x} points={`${x},${y} ${x + 13},${y + 2} ${x + 5},${y + 14}`} fill={c(col)} />)}
        </g>
        {/* the stupa: a stepped base, a white dome, the golden spire */}
        <polygon points="40,100 80,112 120,100 80,88" fill={c('paper-sunken')} />
        <path d="M50 98 Q80 46 110 98 Z" fill={c('card')} />
        <rect x="72" y="52" width="16" height="12" fill={c('sun-soft')} />
        <polygon points="74,52 80,22 86,52" fill={c('sun')} />
      </g>
    </svg>
  )
}

// --- isometric pieces (ground point at x, y; things stand up from it) ---------------------------

/** A faint diamond of darker grass: the isometric ground grid, hinted. */
function Patch({ x, y, w = 44 }: { x: number; y: number; w?: number }) {
  return <polygon points={`${x - w},${y} ${x},${y - w / 2} ${x + w},${y} ${x},${y + w / 2}`} fill={c('leaf')} opacity="0.12" />
}

function Shadow({ x, y, r = 18 }: { x: number; y: number; r?: number }) {
  return <ellipse cx={x} cy={y} rx={r} ry={r / 2} fill={c('leaf-edge')} opacity="0.18" />
}

function Tree({ x, y, small }: { x: number; y: number; small?: boolean }) {
  const r = small ? 13 : 19
  return (
    <g>
      <Shadow x={x} y={y} r={r} />
      <rect x={x - 3} y={y - r - 6} width="6" height={r + 6} rx="2" fill={c('on-sun')} />
      <circle cx={x} cy={y - r - 12} r={r} fill={c('leaf')} stroke={c('leaf-edge')} strokeWidth="2.5" />
      <circle cx={x - r / 3} cy={y - r - 16} r={r / 3} fill={c('leaf-soft')} opacity="0.7" />
    </g>
  )
}

function Pine({ x, y }: { x: number; y: number }) {
  return (
    <g stroke={c('leaf-edge')} strokeWidth="2.5" strokeLinejoin="round">
      <Shadow x={x} y={y} r={16} />
      <rect x={x - 3} y={y - 10} width="6" height="10" fill={c('on-sun')} stroke="none" />
      <polygon points={`${x},${y - 56} ${x - 16},${y - 26} ${x + 16},${y - 26}`} fill={c('leaf')} />
      <polygon points={`${x},${y - 40} ${x - 20},${y - 8} ${x + 20},${y - 8}`} fill={c('leaf')} />
    </g>
  )
}

// --- Nepali houses, isometric (front corner on the ground at x, y; lit from the left) -----------

type V = [number, number]
const P = (a: V[]) => a.map((q) => q.map((v) => Math.round(v * 10) / 10).join(',')).join(' ')
const up = (p: V, k: number): V => [p[0], p[1] - k]
const mix = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

/** A square block: front, left, right and back ground corners. */
function block(x: number, y: number, w: number) {
  return { F: [x, y] as V, L: [x - w, y - w / 2] as V, R: [x + w, y - w / 2] as V, B: [x, y - w] as V }
}

/** Two walls, the right one in shade. */
function Walls({ b, h, left, right = left }: { b: ReturnType<typeof block>; h: number; left: string; right?: string }) {
  const { F, L, R } = b
  return (
    <>
      <polygon points={P([L, F, up(F, h), up(L, h)])} fill={c(left)} />
      <polygon points={P([F, R, up(R, h), up(F, h)])} fill={c(right)} />
      <polygon points={P([F, R, up(R, h), up(F, h)])} fill={c('ink')} opacity="0.14" stroke="none" />
    </>
  )
}

/** A window (or door) on a wall: `u` along the wall from its left end, `v` px up, `ww` wide (share of
 * the wall), `wh` px tall. */
function Opening({ from, to, u, v, ww, wh, fill = 'on-sun', frame }: { from: V; to: V; u: number; v: number; ww: number; wh: number; fill?: string; frame?: string }) {
  const a = up(mix(from, to, u), v)
  const b2 = up(mix(from, to, u + ww), v)
  return <polygon points={P([a, b2, up(b2, wh), up(a, wh)])} fill={c(fill)} stroke={frame ? c(frame) : undefined} strokeWidth={frame ? 2 : undefined} />
}

/** A gable roof, ridge running back from the left wall, with the eaves out past the walls. */
function Gable({ b, h, rise, fill, end = 'card', over = 6 }: { b: ReturnType<typeof block>; h: number; rise: number; fill: string; end?: string; over?: number }) {
  const L = up([b.L[0] - over, b.L[1]], h)
  const F = up([b.F[0], b.F[1] + over / 2], h)
  const R = up([b.R[0] + over, b.R[1]], h)
  const B = up([b.B[0], b.B[1] - over / 2], h)
  const p1 = up(mix(L, F, 0.5), rise)
  const p2 = up(mix(B, R, 0.5), rise)
  return (
    <>
      <polygon points={P([L, p1, p2, B])} fill={c(fill)} />
      {/* the gable end: the left wall carried up under the ridge */}
      <polygon points={P([up(b.L, h), up(b.F, h), up(mix(b.L, b.F, 0.5), h + rise - 3)])} fill={c(end)} />
      <polygon points={P([F, R, p2, p1])} fill={c(fill)} />
      <polygon points={P([F, R, p2, p1])} fill={c('ink')} opacity="0.16" stroke="none" />
    </>
  )
}

/** A pyramid (hipped) roof. */
function Hip({ b, h, rise, fill, over = 6 }: { b: ReturnType<typeof block>; h: number; rise: number; fill: string; over?: number }) {
  const L = up([b.L[0] - over, b.L[1]], h)
  const F = up([b.F[0], b.F[1] + over / 2], h)
  const R = up([b.R[0] + over, b.R[1]], h)
  const apex = up([b.F[0], b.F[1] - (b.F[1] - b.B[1]) / 2], h + rise)
  return (
    <>
      <polygon points={P([L, F, apex])} fill={c(fill)} />
      <polygon points={P([F, R, apex])} fill={c(fill)} />
      <polygon points={P([F, R, apex])} fill={c('ink')} opacity="0.16" stroke="none" />
    </>
  )
}

const HOUSE = { stroke: c('ink-3'), strokeWidth: 1.5, strokeLinejoin: 'round' as const }

/** Kathmandu valley: three storeys of red brick, dark carved wooden windows, a tiled roof. */
function NewariHouse({ x, y }: { x: number; y: number }) {
  const b = block(x, y, 24)
  const h = 72
  return (
    <g {...HOUSE}>
      <Shadow x={x} y={y - 10} r={34} />
      <Walls b={b} h={h} left="coral-edge" />
      {[8, 32, 54].map((v, k) => (
        <g key={v}>
          <Opening from={b.L} to={b.F} u={k === 1 ? 0.15 : 0.3} v={v} ww={k === 1 ? 0.7 : 0.4} wh={k === 1 ? 14 : 12} />
          <Opening from={b.F} to={b.R} u={k === 1 ? 0.15 : 0.3} v={v} ww={k === 1 ? 0.7 : 0.4} wh={k === 1 ? 14 : 12} />
        </g>
      ))}
      <Gable b={b} h={h} rise={22} fill="on-sun" end="coral-edge" over={8} />
    </g>
  )
}

/** A hill village: red-ochre below, white above, a grey slate roof. */
function HillHouse({ x, y }: { x: number; y: number }) {
  const b = block(x, y, 30)
  const h = 40
  return (
    <g {...HOUSE}>
      <Shadow x={x} y={y - 12} r={42} />
      <Walls b={b} h={h} left="card" />
      <polygon points={P([b.L, b.F, up(b.F, 18), up(b.L, 18)])} fill={c('coral')} />
      <polygon points={P([b.F, b.R, up(b.R, 18), up(b.F, 18)])} fill={c('coral')} />
      <polygon points={P([b.F, b.R, up(b.R, 18), up(b.F, 18)])} fill={c('ink')} opacity="0.14" stroke="none" />
      <Opening from={b.L} to={b.F} u={0.4} v={0} ww={0.22} wh={22} />
      <Opening from={b.F} to={b.R} u={0.2} v={24} ww={0.22} wh={10} />
      <Opening from={b.F} to={b.R} u={0.6} v={24} ww={0.22} wh={10} />
      <Gable b={b} h={h} rise={24} fill="line-strong" />
    </g>
  )
}

/** The Terai: mud walls and a deep thatched roof. */
function TeraiHut({ x, y }: { x: number; y: number }) {
  const b = block(x, y, 24)
  const h = 24
  return (
    <g {...HOUSE}>
      <Shadow x={x} y={y - 10} r={36} />
      <Walls b={b} h={h} left="sun-soft" />
      <Opening from={b.L} to={b.F} u={0.4} v={0} ww={0.26} wh={18} />
      <Opening from={b.F} to={b.R} u={0.4} v={8} ww={0.2} wh={8} />
      <Hip b={b} h={h} rise={30} fill="sun" over={10} />
      <g stroke={c('sun-edge')} strokeWidth="1" opacity="0.8">
        {[0.25, 0.5, 0.75].map((t) => {
          const a = mix(up([b.L[0] - 10, b.L[1]], h), up(b.F, h), t)
          const ap = up([b.F[0], b.F[1] - (b.F[1] - b.B[1]) / 2], h + 30)
          return <line key={t} x1={a[0]} y1={a[1]} x2={mix(a, ap, 0.5)[0]} y2={mix(a, ap, 0.5)[1]} />
        })}
      </g>
    </g>
  )
}

/** The mountains: stone walls, a blue tin roof, bright window frames, a prayer-flag pole. */
function SherpaHouse({ x, y }: { x: number; y: number }) {
  const b = block(x, y, 30)
  const h = 34
  const pole: V = [x + 40, y - 6]
  return (
    <g {...HOUSE}>
      <Shadow x={x} y={y - 12} r={44} />
      <Walls b={b} h={h} left="paper-sunken" />
      <g stroke={c('line-strong')} strokeWidth="1" opacity="0.6" fill="none">
        {[10, 20].map((v) => <polyline key={v} points={P([up(b.L, v), up(b.F, v), up(b.R, v)])} />)}
      </g>
      <Opening from={b.L} to={b.F} u={0.2} v={12} ww={0.22} wh={12} fill="sky-soft" frame="coral" />
      <Opening from={b.L} to={b.F} u={0.6} v={0} ww={0.22} wh={20} />
      <Opening from={b.F} to={b.R} u={0.35} v={12} ww={0.25} wh={12} fill="sky-soft" frame="leaf-edge" />
      <Hip b={b} h={h} rise={12} fill="sky" />
      <line x1={pole[0]} y1={pole[1]} x2={pole[0]} y2={pole[1] - 60} strokeWidth="2" />
      {(['sky', 'card', 'coral', 'leaf', 'sun'] as const).map((col, k) => (
        <polygon key={col} points={P([[pole[0], pole[1] - 58 + k * 9], [pole[0] + 12, pole[1] - 55 + k * 9], [pole[0], pole[1] - 51 + k * 9]])} fill={c(col)} strokeWidth="1" />
      ))}
    </g>
  )
}

/** Today's town: painted concrete, a flat roof with rebar left for the next storey, a water tank. */
function ModernHouse({ x, y }: { x: number; y: number }) {
  const b = block(x, y, 26)
  const h = 54
  const top = { L: up(b.L, h), F: up(b.F, h), R: up(b.R, h), B: up(b.B, h) }
  const tank: V = mix(top.B, top.F, 0.45)
  return (
    <g {...HOUSE}>
      <Shadow x={x} y={y - 10} r={38} />
      <Walls b={b} h={h} left="coral-soft" />
      {[8, 32].map((v) => (
        <g key={v}>
          <Opening from={b.L} to={b.F} u={0.2} v={v} ww={0.3} wh={12} fill="sky" frame="card" />
          <Opening from={b.F} to={b.R} u={0.45} v={v} ww={0.3} wh={12} fill="sky" frame="card" />
        </g>
      ))}
      <polyline points={P([up(b.L, 27), up(b.F, 27), up(b.R, 27)])} fill="none" strokeWidth="2.5" />
      <polygon points={P([top.L, top.F, top.R, top.B])} fill={c('card')} />
      <g strokeWidth="1.5" stroke={c('ink-4')}>
        {[top.L, top.F, top.R].map((q, k) => <line key={k} x1={q[0]} y1={q[1]} x2={q[0]} y2={q[1] - 10} />)}
      </g>
      <rect x={tank[0] - 7} y={tank[1] - 16} width="14" height="14" fill={c('ink-3')} />
      <ellipse cx={tank[0]} cy={tank[1] - 16} rx="7" ry="3" fill={c('ink-4')} />
    </g>
  )
}

function Pond({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <ellipse cx={x} cy={y} rx="48" ry="22" fill={c('sky-soft')} stroke={c('sky')} strokeOpacity="0.5" strokeWidth="3" />
      <ellipse cx={x - 14} cy={y - 4} rx="10" ry="3" fill={c('card')} opacity="0.8" />
    </g>
  )
}

function Tufts({ x, y }: { x: number; y: number }) {
  return (
    <g stroke={c('leaf-edge')} strokeWidth="2" strokeLinecap="round" opacity="0.35" fill="none">
      <path d={`M${x - 6} ${y} l-3 -9 M${x} ${y} l0 -12 M${x + 6} ${y} l3 -9`} />
      <path d={`M${x + 24} ${y + 14} l-3 -8 M${x + 29} ${y + 14} l0 -10 M${x + 34} ${y + 14} l3 -8`} />
    </g>
  )
}

