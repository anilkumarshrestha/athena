// When does each part of a spoken word land? (Clap the word's demo finger, DESIGN.md §6.19)
//
// The narrator's recording of the word is decoded in the browser and its loudness traced in
// 10 ms steps. Each part (syllable) has one loud vowel, so the n loudest peaks with a dip
// between them are the n parts; a clap lands on the vowel, which is where people clap too.
// The quietest point between two vowels splits the parts, so the demo can say them one at a
// time ("sun … sets"). If the recording does not show n clear peaks, the spoken stretch is
// split evenly (silence at either end cut off). Code only, no model.

const HOP_S = 0.01 // one loudness value per 10 ms
const WIN_S = 0.025 // over a 25 ms window
const SMOOTH = 5 // then averaged over 50 ms
const MIN_GAP_S = 0.12 // two parts are never closer than this
const DIP = 0.75 // between two parts the loudness falls below 75% of the quieter peak
const VOICED = 0.12 // louder than 12% of the loudest frame counts as speech

function envelope(x: Float32Array, rate: number): number[] {
  const hop = Math.round(HOP_S * rate)
  const win = Math.round(WIN_S * rate)
  const raw: number[] = []
  for (let i = 0; i + win <= x.length; i += hop) {
    let e = 0
    for (let j = i; j < i + win; j++) e += x[j] * x[j]
    raw.push(Math.sqrt(e / win))
  }
  return raw.map((_, i) => {
    const a = Math.max(0, i - (SMOOTH >> 1))
    const b = Math.min(raw.length, i + (SMOOTH >> 1) + 1)
    let s = 0
    for (let k = a; k < b; k++) s += raw[k]
    return s / (b - a)
  })
}

export type Parts = {
  peaks: number[] // seconds: the vowel of each part, where the clap lands
  bounds: number[] // seconds: n + 1 edges; part k plays from bounds[k] to bounds[k + 1]
}

/** Where each of the n parts is in the recording: its vowel, and the quiet dips that split it. */
export function beatPartsFrom(x: Float32Array, rate: number, n: number): Parts {
  const env = envelope(x, rate)
  const top = Math.max(...env, 0)
  const dur = x.length / rate
  if (!top || n < 1) return { peaks: [], bounds: [] }
  const voiced = env.map((v) => v > VOICED * top)
  const first = voiced.indexOf(true)
  const last = voiced.lastIndexOf(true)
  const start = Math.max(0, first * HOP_S - 0.04) // a little air before and after the word
  const end = Math.min(dur, (last + 1) * HOP_S + WIN_S + 0.06)

  // candidate parts: local loudness peaks inside the speech, loudest first
  const cands: number[] = []
  for (let i = Math.max(1, first); i < Math.min(env.length - 1, last + 1); i++)
    if (env[i] >= env[i - 1] && env[i] > env[i + 1] && env[i] > 2 * VOICED * top) cands.push(i)
  cands.sort((a, b) => env[b] - env[a])

  const gap = Math.round(MIN_GAP_S / HOP_S)
  const lowest = (a: number, b: number) => {
    let m = a
    for (let k = a; k <= b; k++) if (env[k] < env[m]) m = k
    return m
  }
  const chosen: number[] = []
  for (const p of cands) {
    if (chosen.length === n) break
    const ok = chosen.every((c) => {
      const [lo, hi] = c < p ? [c, p] : [p, c]
      return hi - lo >= gap && env[lowest(lo, hi)] < DIP * Math.min(env[c], env[p])
    })
    if (ok) chosen.push(p)
  }
  if (chosen.length === n) {
    chosen.sort((a, b) => a - b)
    // split at the quietest point between two vowels (a consonant or a pause)
    const cuts = chosen.slice(1).map((p, k) => lowest(chosen[k], p) * HOP_S + WIN_S / 2)
    return { peaks: chosen.map((i) => i * HOP_S + WIN_S / 2), bounds: [start, ...cuts, end] }
  }

  // no clear peaks: n even shares of the spoken stretch, the clap in the middle of each
  const share = (end - start) / n
  return {
    peaks: Array.from({ length: n }, (_, k) => start + (k + 0.5) * share),
    bounds: Array.from({ length: n + 1 }, (_, k) => start + k * share),
  }
}

/** Fetch and decode the word, then find its parts. Null when the audio can't be read. */
export async function beatParts(url: string, n: number): Promise<(Parts & { blobUrl: string }) | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const bytes = await res.arrayBuffer()
    const blobUrl = URL.createObjectURL(new Blob([bytes], { type: res.headers.get('content-type') ?? 'audio/wav' }))
    // an offline context decodes without needing a tap first (autoplay rules)
    const buf = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes.slice(0))
    return { ...beatPartsFrom(buf.getChannelData(0), buf.sampleRate, n), blobUrl }
  } catch {
    return null
  }
}
