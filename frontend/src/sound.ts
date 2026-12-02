// Sound effects (DESIGN.md §4 Sound), synthesised with the Web Audio API: no files.
// Short, soft, warm; never a "wrong" sound; silent while the mic records (the caller
// must not play during recording); muted by a parent toggle remembered on this device.

let ctx: AudioContext | null = null
const KEY = 'athena.sound'

function muted(): boolean {
  try {
    return localStorage.getItem(KEY) === 'off'
  } catch {
    return false
  }
}

export function soundOn(): boolean {
  return !muted()
}

export function setSoundOn(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    /* private mode: stays on for this visit */
  }
}

function ac(): AudioContext | null {
  if (muted()) return null
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  } catch {
    return null
  }
}

// One soft note: sine (or triangle) with a quick attack and gentle decay.
function note(freq: number, start: number, dur: number, vol = 0.12, type: OscillatorType = 'sine', glideTo?: number) {
  const a = ac()
  if (!a) return
  const t = a.currentTime + start
  const osc = a.createOscillator()
  const gain = a.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t + dur)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(gain).connect(a.destination)
  osc.start(t)
  osc.stop(t + dur + 0.02)
}

// The microphone is open: no effects (they would be recorded and confuse speech-to-text).
let micOpen = false
export function setMicOpen(open: boolean): void {
  micOpen = open
}
export const isMicOpen = (): boolean => micOpen

export const sfx = {
  /** a story page turns (§6.25): a soft papery swish, two falling notes */
  flip: () => {
    note(520, 0, 0.09, 0.05, 'triangle', 260)
    note(380, 0.07, 0.12, 0.04, 'triangle', 190)
  },
  /** tap a word, tile, letter card */
  pop: () => note(660, 0, 0.09, 0.1, 'sine', 990),
  /** go back / forward / home: softer and lower than pop */
  tock: () => note(420, 0, 0.07, 0.08, 'sine', 330),
  /** record start / stop */
  click: () => note(1200, 0, 0.04, 0.06, 'triangle'),
  /** reading scored, retry correct: warm two notes (C6, E6) */
  chime: () => {
    note(1046.5, 0, 0.35, 0.09)
    note(1318.5, 0.09, 0.4, 0.08)
  },
  /** new letters unlocked: small rising sparkle */
  sparkle: () => [1318.5, 1568, 2093].forEach((f, i) => note(f, i * 0.06, 0.22, 0.06)),
  /** animal hops to the next stone: water plop */
  plop: () => note(520, 0, 0.16, 0.12, 'sine', 180),
  /** river crossed: short happy tune (C5 E5 G5 C6) */
  tada: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, i * 0.11, i === 3 ? 0.45 : 0.18, 0.1, 'triangle')),
  /** finishing well, with the Celebration: Athena's signature cheer (DESIGN.md §4). A soft rising
   *  bell arpeggio (G5 C6 E6 G6), each note with a faint octave overtone, landing on a held C7
   *  shimmer (two slightly detuned sines) that fades over ~0.9 s. Always the same, so it is learnt. */
  cheer: () => {
    if (micOpen) return
    ;[783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) => {
      note(f, i * 0.075, 0.55, 0.055)
      note(f * 2, i * 0.075, 0.25, 0.012)
    })
    note(2093, 0.3, 0.95, 0.04)
    note(2099, 0.3, 0.95, 0.018)
  },
}

// Every child tap (DESIGN.md §4 Sound, §6.10): pop to choose, tock to move. Repeat taps on the
// same control within 80 ms sound once; a short vibration where the browser supports it.
export type TapKind = 'choose' | 'nav'
const lastTap = new WeakMap<object, number>()
// A line spoken the instant a tap sounds plays over it and comes across as a double tap (user
// 2026-12-02: Teach, the letter game). Speech started within TAP_GAP_MS of a tap waits for it.
const TAP_GAP_MS = 220
let lastTapAt = -1e9
/** how long a sound about to start should wait so it doesn't land on a tap's own sound */
export function tapEchoMs(): number {
  return Math.max(0, lastTapAt + TAP_GAP_MS - performance.now())
}
export function tap(kind: TapKind = 'choose', control?: object): void {
  if (micOpen) return
  const now = performance.now()
  if (control) {
    if (now - (lastTap.get(control) ?? -1e9) < 80) return
    lastTap.set(control, now)
  }
  lastTapAt = now
  if (kind === 'nav') sfx.tock()
  else sfx.pop()
  if (soundOn()) {
    try {
      navigator.vibrate?.(10)
    } catch {
      /* not supported */
    }
  }
}

// Music made once with Lyria (scripts/make_music.py), shipped in /music. Jingles celebrate;
// they follow the sound toggle and never play while the microphone is open. Decoded ahead of time
// (preloadJingle when a screen opens) and played through Web Audio with a short fade-in, so they
// start on time and without a click; a cold <audio> element fetched on the spot started late and
// stuttered on phones.
export type JingleId = 'story_done' | 'cat'
export type Jingle = {
  /** fade out (ms) and stop */
  stop: (fadeMs?: number) => void
  /** lower the volume to `level` (0..1 of the start volume) under speech, or back up with 1 */
  duck: (level: number, ms?: number) => void
}

const buffers = new Map<JingleId, Promise<AudioBuffer | null>>()
function buffer(id: JingleId): Promise<AudioBuffer | null> {
  const a = ac()
  if (!a) return Promise.resolve(null)
  let b = buffers.get(id)
  if (!b) {
    b = fetch(`/music/${id}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => a.decodeAudioData(data))
      .catch(() => {
        buffers.delete(id) // try again next time
        return null
      })
    buffers.set(id, b)
  }
  return b
}

/** Fetch and decode a jingle now, so it plays the instant it is asked for. Silent. */
export function preloadJingle(id: JingleId): void {
  void buffer(id)
}

export function jingle(id: JingleId, volume = 0.7): Jingle | null {
  const a = ac()
  if (!a || micOpen) return null
  const gain = a.createGain()
  gain.gain.value = 0.0001
  gain.connect(a.destination)
  let src: AudioBufferSourceNode | null = null
  let stopped = false
  let level = 1 // ducked level, kept so a duck asked before the start still holds
  const ramp = (to: number, ms: number) => {
    const t = a.currentTime
    gain.gain.cancelScheduledValues(t)
    gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), t)
    gain.gain.linearRampToValueAtTime(Math.max(to, 0.0001), t + ms / 1000)
  }
  buffer(id).then((buf) => {
    if (!buf || stopped || micOpen) return
    src = a.createBufferSource()
    src.buffer = buf
    src.connect(gain)
    src.onended = () => gain.disconnect()
    src.start()
    ramp(volume * level, 40) // fade in: no click on the first frame
  })
  return {
    stop: (fadeMs = 150) => {
      if (stopped) return
      stopped = true
      ramp(0, fadeMs)
      try {
        src?.stop(a.currentTime + fadeMs / 1000 + 0.02)
      } catch {
        /* already ended */
      }
    },
    duck: (to, ms = 250) => {
      level = to
      if (!stopped && src) ramp(volume * level, ms)
    },
  }
}
