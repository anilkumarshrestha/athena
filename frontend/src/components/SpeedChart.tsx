import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api, type Growth, type Language } from '../api'
import { bi, uiLang } from '../ui'

// DESIGN.md §6.24: reading speed (words correct a minute) per reading day, one `primary` line,
// against the guide (45 Nepali, 60 English) as a dashed `ink-3` line, always "a guide, not a test".
// A sentence above says the change in words, so the chart is never needed to get the point.
// Hover or tap a day for its numbers; the same numbers are in the table under it.

const H = 160 // plot height, px
const PAD = { top: 12, right: 12, bottom: 24, left: 32 }

const short = (iso: string) => new Date(`${iso}T00:00`).toLocaleDateString(uiLang() === 'ne' ? 'ne-NP' : undefined, { day: 'numeric', month: 'short' })

export function SpeedChart({ learnerId, lang, name }: { learnerId: string; lang: Language; name: string }) {
  const [g, setG] = useState<Growth | null>(null)
  const [w, setW] = useState(0)
  const [hover, setHover] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    api.growth(learnerId, lang).then(setG).catch(() => setG(null))
  }, [learnerId, lang])
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [g])

  const pts = (g?.timeline ?? []).filter((p) => p.wcpm != null) as (Growth['timeline'][number] & { wcpm: number })[]
  if (!g) return null

  const guide = g.benchmark
  return (
    <section className="mb-8">
      <h2 className="mb-1 text-h2 font-semibold">{bi('पढ्ने गति', 'Reading speed')}</h2>
      {pts.length < 2 ? (
        <p className="m-0 text-body text-ink-3">
          {bi('दुई दिन ठूलो स्वरले पढेपछि यहाँ रेखा देखिन्छ।', 'A line shows here after two days of reading aloud.')}
        </p>
      ) : (
        <>
          <p className="m-0 mb-3 text-body">
            {(() => {
              const a = pts[0].wcpm, b = pts[pts.length - 1].wcpm
              const ne = `${pts.length} दिनमा, मिनेटमा ${a} बाट ${b} शब्द।`
              const en = `${name} went from ${a} to ${b} words a minute over ${pts.length} reading days.`
              return bi(ne, en)
            })()}
            <span className="text-ink-3"> {bi(`धर्को रेखा: मार्गदर्शन (${guide}), परीक्षा होइन।`, `Dashed line: a guide (${guide}), not a test.`)}</span>
          </p>
          <div ref={box} className="relative rounded-md border border-line bg-card p-2">
            {w > 0 && <Plot pts={pts} guide={guide} width={w - 16} hover={hover} setHover={setHover} />}
          </div>
          <details className="mt-2 text-small">
            <summary className="min-h-6 cursor-pointer text-ink-2">{bi('तालिकामा हेर्नुहोस्', 'Show as a table')}</summary>
            <table className="mt-2 w-full border-collapse font-mono tabular-nums">
              <thead>
                <tr className="text-left text-caption text-ink-3">
                  <th className="py-1 font-medium">{bi('दिन', 'Day')}</th>
                  <th className="py-1 text-right font-medium">{bi('शब्द/मिनेट', 'Words/min')}</th>
                  <th className="py-1 text-right font-medium">{bi('शुद्धता', 'Accuracy')}</th>
                </tr>
              </thead>
              <tbody>
                {pts.map((p) => (
                  <tr key={p.day} className="border-t border-line">
                    <td className="py-1">{short(p.day)}</td>
                    <td className="py-1 text-right">{p.wcpm}</td>
                    <td className="py-1 text-right">{p.accuracy == null ? '—' : `${Math.round(p.accuracy * 100)}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  )
}

type Pt = Growth['timeline'][number] & { wcpm: number }

function Plot({ pts, guide, width, hover, setHover }: {
  pts: Pt[]; guide: number; width: number; hover: number | null; setHover: (i: number | null) => void
}) {
  const top = Math.max(guide, ...pts.map((p) => p.wcpm)) * 1.15
  const iw = width - PAD.left - PAD.right
  const x = (i: number) => PAD.left + (pts.length === 1 ? iw / 2 : (i / (pts.length - 1)) * iw)
  const y = (v: number) => PAD.top + H - (v / top) * H
  const ticks = [0, Math.round(top / 2 / 10) * 10].filter((t, i, a) => a.indexOf(t) === i && Math.abs(t - guide) > top * 0.08)
  const near = (px: number) => {
    let best = 0
    pts.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i })
    return best
  }
  const h = hover == null ? null : pts[hover]
  const last = pts.length - 1

  return (
    <>
      <svg width={width} height={H + PAD.top + PAD.bottom} role="img" className="block touch-none"
        aria-label={bi(`दिनदिनैको मिनेटमा शब्द, ${pts[0].wcpm} बाट ${pts[last].wcpm}; मार्गदर्शन ${guide}`, `Words a minute by day, from ${pts[0].wcpm} to ${pts[last].wcpm}; guide ${guide}`)}
        onPointerMove={(e) => setHover(near(e.clientX - e.currentTarget.getBoundingClientRect().left))}
        onPointerDown={(e) => setHover(near(e.clientX - e.currentTarget.getBoundingClientRect().left))}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}>
        {/* recessive grid + axis labels */}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} className="stroke-line" strokeWidth={1} />
            <text x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-ink-3 font-ui text-caption tabular-nums">{t}</text>
          </g>
        ))}
        {/* the guide: dashed, labelled in words, never a pass mark */}
        <line x1={PAD.left} x2={width - PAD.right} y1={y(guide)} y2={y(guide)} className="stroke-ink-3" strokeWidth={1} strokeDasharray="4 4" />
        <text x={PAD.left - 6} y={y(guide)} dy="0.32em" textAnchor="end" className="fill-ink-3 font-ui text-caption tabular-nums">{guide}</text>
        <text x={width - PAD.right} y={y(guide) - 6} textAnchor="end" className="fill-ink-3 font-ui text-caption">{bi('मार्गदर्शन', 'guide')}</text>
        {/* crosshair */}
        {h && <line x1={x(hover!)} x2={x(hover!)} y1={PAD.top} y2={PAD.top + H} className="stroke-line-strong" strokeWidth={1} />}
        {/* the line, 2px, and 8px markers with a 2px card ring */}
        <polyline points={pts.map((p, i) => `${x(i)},${y(p.wcpm)}`).join(' ')} fill="none" className="stroke-primary" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p, i) => (
          <circle key={p.day} cx={x(i)} cy={y(p.wcpm)} r={hover === i ? 5 : 4} className="fill-primary stroke-card" strokeWidth={2} />
        ))}
        {/* direct labels: first and last value only */}
        <text x={x(0)} y={y(pts[0].wcpm) - 10} textAnchor="start" className="fill-ink-2 font-mono text-caption tabular-nums">{pts[0].wcpm}</text>
        <text x={x(last)} y={y(pts[last].wcpm) - 10} textAnchor="end" className="fill-ink font-mono text-caption font-semibold tabular-nums">{pts[last].wcpm}</text>
        {/* x: first and last day */}
        <text x={x(0)} y={PAD.top + H + 18} textAnchor="start" className="fill-ink-3 font-ui text-caption">{short(pts[0].day)}</text>
        <text x={x(last)} y={PAD.top + H + 18} textAnchor="end" className="fill-ink-3 font-ui text-caption">{short(pts[last].day)}</text>
      </svg>
      {h && (
        <div className="pointer-events-none absolute top-2 rounded-md border border-line bg-card px-3 py-2 text-small shadow-float"
          style={{ left: Math.min(Math.max(8 + x(hover!) - 70, 8), width - 132) }}>
          <div className="text-caption text-ink-3">{short(h.day)}</div>
          <div className="font-mono tabular-nums">{h.wcpm} {bi('शब्द/मिनेट', 'words/min')}</div>
          {h.accuracy != null && <div className="font-mono tabular-nums text-ink-2">{Math.round(h.accuracy * 100)}% {bi('ठीक', 'right')}</div>}
        </div>
      )}
    </>
  )
}
