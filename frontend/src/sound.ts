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
}

// Every child tap (DESIGN.md §4 Sound, §6.10): pop to choose, tock to move. Repeat taps on the
// same control within 80 ms sound once; a short vibration where the browser supports it.
export type TapKind = 'choose' | 'nav'
const lastTap = new WeakMap<object, number>()
export function tap(kind: TapKind = 'choose', control?: object): void {
  if (micOpen) return
  const now = performance.now()
  if (control) {
    if (now - (lastTap.get(control) ?? -1e9) < 80) return
    lastTap.set(control, now)
  }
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
// they follow the sound toggle and are never played while the microphone is open (callers).
export function jingle(id: 'story_done' | 'cat', volume = 0.7): HTMLAudioElement | null {
  if (!soundOn()) return null
  const a = new Audio(`/music/${id}.mp3`)
  a.volume = volume
  a.play().catch(() => {})
  return a // so a screen can stop it (e.g. when the microphone opens)
}
