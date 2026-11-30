import type { Learner } from './api'

// Small helpers about one child, shared by "Who's reading?", the child's home and grown-ups.

// Decorative child accents, cycled by index. Full class strings so Tailwind sees them.
export const ACCENTS = [
  { tile: 'bg-sky-soft border-sky', ring: 'border-sky', btn: 'bg-sky border-sky-edge text-on-primary' },
  { tile: 'bg-sun-soft border-sun', ring: 'border-sun', btn: 'bg-sun border-sun-edge text-on-sun' },
  { tile: 'bg-leaf-soft border-leaf', ring: 'border-leaf', btn: 'bg-leaf border-leaf-edge text-on-primary' },
  { tile: 'bg-coral-soft border-coral', ring: 'border-coral', btn: 'bg-coral border-coral-edge text-on-primary' },
] as const

/** A child's accent stays the same everywhere (from the id, not the list position). */
export function accentOf(id: string) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return ACCENTS[h % ACCENTS.length]
}

// The reading buddy is the child's favourite animal (athena/profile.py BUDDIES).
const BUDDY_NE: Record<string, string> = {
  goat: 'बाख्रा', cat: 'बिरालो', dog: 'कुकुर', hen: 'कुखुरा', cow: 'गाई', buffalo: 'भैंसी', bird: 'चरा', yak: 'याक', rabbit: 'खरायो',
}
const animalOf = (l: Learner) => (l.profile.favorite_animal && l.profile.favorite_animal in BUDDY_NE ? l.profile.favorite_animal : 'cat')
export const buddyNe = (l: Learner) => BUDDY_NE[animalOf(l)]
export const buddyEn = (l: Learner) => animalOf(l)
/** The day's minutes for the bar on the child's card: the parent's limit, else 15 (no limit). */
export const goalOf = (l: Learner) => Number(l.settings.daily_minutes ?? 0) || 15
/** Level numbers are for ages 9+ (and grown-ups); younger children see the path, not the number. */
export const showsLevelNumbers = (l: Learner) => Number(l.profile.age ?? 10) >= 9
export const learns = (l: Learner, lang: 'ne' | 'en') => (l.profile.languages ?? 'both') === 'both' || l.profile.languages === lang

// Opening the app (UX_AUDIT §8.1): this device remembers the last child and opens on them, so
// siblings don't read on each other's profile. Changing child goes through the grown-up gate.
// A classroom tablet can opt out ("shared device": ask who's reading every time).
const LAST_KEY = 'athena.lastLearner'
const SHARED_KEY = 'athena.sharedDevice'

function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null // storage blocked: behave like a new device
  }
}
function writeKey(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* private mode: forgotten after this visit */
  }
}

export const lastLearner = (): string | null => readKey(LAST_KEY)
export const setLastLearner = (id: string | null): void => writeKey(LAST_KEY, id)
export const sharedDevice = (): boolean => readKey(SHARED_KEY) === 'on'
export const setSharedDevice = (on: boolean): void => writeKey(SHARED_KEY, on ? 'on' : null)

/** Where "open the app" goes: a child's home, or null for the picker. */
export function openOn(learners: Learner[]): string | null {
  if (sharedDevice()) return null
  const last = lastLearner()
  if (last && learners.some((l) => l.id === last)) return last
  return learners.length === 1 ? learners[0].id : null
}

// Maths stars last seen on this device, per child and language: a gained star is celebrated once.
// Only maths shows stars on the child home; bigger stories are celebrated by LevelUpCard.
const STARS_KEY = 'athena.stars.v2'

/** Once, when a maths tile has more stars than last time on this device: which one, and how many now. */
export function gainedStar(l: Learner): { lang: 'ne' | 'en'; stars: number } | null {
  try {
    const seen = JSON.parse(localStorage.getItem(STARS_KEY) ?? '{}') as Record<string, number>
    let gained: { lang: 'ne' | 'en'; stars: number } | null = null
    for (const lang of ['ne', 'en'] as const) {
      const key = `${l.id}/${lang}`
      const now = l.maths_level[lang] ?? 1
      if (seen[key] !== undefined && now > seen[key] && learns(l, lang)) gained ??= { lang, stars: now }
      seen[key] = now
    }
    localStorage.setItem(STARS_KEY, JSON.stringify(seen))
    return gained
  } catch {
    return null // storage blocked: no celebration, nothing else changes
  }
}
