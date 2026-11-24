// DESIGN.md §6.14: the world behind the quest path. Flat shapes in theme tokens only (no gradients,
// no text). The climb goes from terai rice terraces at the bottom, through green hills, up to
// Himalayan peaks with prayer flags at the top, so the far stops sit in the mountains.
// Decorative: aria-hidden, never tappable. Bands are cropped at the sides (slice), never stretched.

const c = (name: string) => `var(--color-${name})`

/** Behind the whole map: sky and mountains on top, fields at the bottom, hills (the plain
 * leaf-soft of the map itself) between them. */
export function QuestScenery() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <Mountains />
      <Fields />
    </div>
  )
}

function Mountains() {
  return (
    <svg className="absolute inset-x-0 top-0 h-80 w-full bg-sky-soft lg:h-128" viewBox="0 0 800 320" preserveAspectRatio="xMidYMax slice">
      {/* clouds */}
      <g fill={c('card')}>
        <ellipse cx="130" cy="52" rx="46" ry="16" /><ellipse cx="160" cy="40" rx="28" ry="18" />
        <ellipse cx="560" cy="34" rx="40" ry="14" /><ellipse cx="586" cy="24" rx="24" ry="14" />
        <ellipse cx="710" cy="96" rx="34" ry="12" />
        <ellipse cx="330" cy="88" rx="30" ry="10" />
      </g>
      {/* far peaks */}
      <polygon points="0,250 90,140 170,210 260,80 360,200 430,130 520,220 610,66 720,190 800,120 800,320 0,320"
        fill={c('paper-sunken')} stroke={c('line')} strokeWidth="3" strokeLinejoin="round" />
      {/* snow caps */}
      <g fill={c('card')} stroke={c('line')} strokeWidth="2" strokeLinejoin="round">
        <polygon points="90,140 66,170 80,164 92,176 104,164 112,166" />
        <polygon points="260,80 226,122 244,114 260,128 276,114 294,120" />
        <polygon points="430,130 410,154 424,150 434,160 446,150 454,152" />
        <polygon points="610,66 572,112 592,104 610,120 628,104 650,114" />
        <polygon points="800,120 770,156 786,150 800,162" />
      </g>
      {/* prayer flags between two peaks (muted: the stops, not the scenery, hold the eye) */}
      <g opacity="0.4">
      <path d="M262 168 Q350 200 438 176" fill="none" stroke={c('ink-3')} strokeWidth="2" />
      <g stroke={c('ink-3')} strokeWidth="1">
        {[
          [282, 176, 'sky'], [304, 184, 'card'], [326, 189, 'coral'], [348, 191, 'leaf'], [370, 190, 'sun'],
          [392, 187, 'sky'], [414, 182, 'card'],
        ].map(([x, y, col]) => (
          <polygon key={x} points={`${x},${y} ${Number(x) + 14},${Number(y) + 1} ${Number(x) + 6},${Number(y) + 14}`} fill={c(String(col))} />
        ))}
      </g>
      </g>
      {/* green foothills meeting the map's leaf-soft */}
      <path d="M0 320 L0 270 Q100 236 200 262 T400 258 T600 252 T800 262 L800 320 Z" fill={c('leaf-soft')} />
      <path d="M0 270 Q100 236 200 262 T400 258 T600 252 T800 262" fill="none" stroke={c('leaf')} strokeOpacity="0.35" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

function Fields() {
  // rice terraces: curved strips, each edged in leaf
  const rows = [0, 1, 2, 3, 4]
  return (
    <svg className="absolute inset-x-0 bottom-0 h-64 w-full lg:h-104" viewBox="0 0 800 256" preserveAspectRatio="xMidYMin slice">
      {rows.map((r) => {
        const y = 40 + r * 44
        return (
          <path key={r} d={`M0 ${y + 8} Q200 ${y - 14} 400 ${y + 4} T800 ${y} L800 256 L0 256 Z`}
            fill={c(r % 2 ? 'sun-soft' : 'leaf-soft')} stroke={c('leaf')} strokeOpacity="0.35" strokeWidth="3" />
        )
      })}
      {/* a small house and trees, muted */}
      <g opacity="0.4">
      <g transform="translate(520 70)">
        <rect x="0" y="22" width="56" height="38" fill={c('card')} stroke={c('ink-3')} strokeWidth="2" />
        <polygon points="-8,24 28,0 64,24" fill={c('coral')} stroke={c('coral-edge')} strokeWidth="2" strokeLinejoin="round" />
        <rect x="22" y="38" width="12" height="22" fill={c('sky')} />
      </g>
      <RoundTree x={280} y={74} />
      <RoundTree x={318} y={92} small />
      </g>
    </svg>
  )
}

function RoundTree({ x, y, small }: { x: number; y: number; small?: boolean }) {
  const r = small ? 16 : 24
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-3" y="0" width="6" height={r + 6} fill={c('on-sun')} />
      <circle cx="0" cy="0" r={r} fill={c('leaf')} stroke={c('leaf-edge')} strokeWidth="3" />
    </g>
  )
}

export type DecorKind = 'pine' | 'tree' | 'bush'

/** A small piece of scenery beside a stop, on the side away from the trail. `wide` ones show only
 * on wider screens, where the map would otherwise be a plain field; `far` ones sit outside the path's
 * column on large screens. */
export function Decor({ kind, left, wide, far }: { kind: DecorKind; left: number; wide?: boolean; far?: boolean }) {
  return (
    <svg aria-hidden className={`pointer-events-none absolute size-16 opacity-40 ${far ? 'top-6 hidden lg:block' : wide ? 'top-10 hidden md:block' : 'top-2'}`} style={{ left: `${left}%` }} viewBox="0 0 64 64">
      {kind === 'pine' && (
        <g stroke={c('leaf-edge')} strokeWidth="2" strokeLinejoin="round">
          <rect x="29" y="50" width="6" height="12" fill={c('on-sun')} stroke="none" />
          <polygon points="32,4 14,30 50,30" fill={c('leaf')} />
          <polygon points="32,18 10,52 54,52" fill={c('leaf')} />
          <ellipse cx="54" cy="58" rx="9" ry="5" fill={c('line-strong')} stroke="none" />
        </g>
      )}
      {kind === 'tree' && (
        <g>
          <rect x="29" y="34" width="6" height="26" fill={c('on-sun')} />
          <circle cx="32" cy="26" r="20" fill={c('leaf')} stroke={c('leaf-edge')} strokeWidth="3" />
          <circle cx="24" cy="22" r="3" fill={c('coral')} /><circle cx="40" cy="30" r="3" fill={c('coral')} />
        </g>
      )}
      {kind === 'bush' && (
        <g fill={c('leaf')} stroke={c('leaf-edge')} strokeWidth="2">
          <ellipse cx="22" cy="48" rx="14" ry="11" />
          <ellipse cx="40" cy="46" rx="16" ry="13" />
          <circle cx="12" cy="58" r="3" fill={c('sun')} stroke="none" />
          <circle cx="54" cy="58" r="3" fill={c('coral')} stroke="none" />
        </g>
      )}
    </svg>
  )
}
