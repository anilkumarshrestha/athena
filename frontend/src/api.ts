import type { components } from './api-types'

export type Learner = components['schemas']['LearnerOut'] & { read_at?: number[] } // read_at: last 8 days of readings
export type Story = components['schemas']['StoryOut']
export type Attempt = components['schemas']['AttemptLog']
export type Language = Story['language']
export type DisplayWord = components['schemas']['DisplayWord']
export type ReadResult = components['schemas']['ReadOut']
export type CloseResult = components['schemas']['CloseOut']

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    // FastAPI validation errors come as a list: show the first message
    const detail = Array.isArray(body.detail) ? body.detail[0]?.msg : body.detail
    throw new Error(detail ?? `HTTP ${res.status}`)
  }
  return res.json()
}

export const api = {
  learners: () => fetch('/api/learners').then(json<Learner[]>),
  learner: (id: string) => fetch(`/api/learners/${id}`).then(json<Learner>),
  diagnostic: (learnerId: string, lang: Language) =>
    fetch(`/api/learners/${learnerId}/diagnostic/${lang}`).then(json<components['schemas']['DiagnosticOut']>),
  diagnosticSoundUrl: (lang: Language, text: string) => `/api/diagnostic/${lang}/sound/${encodeURIComponent(text)}`,
  placement: (learnerId: string, language: Language, responses: Record<string, boolean>, times_ms: Record<string, number> = {}) =>
    fetch(`/api/learners/${learnerId}/placement`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ language, responses, times_ms }),
    }).then(json<components['schemas']['PlacementOut']>),
  deleteLearner: (id: string) =>
    fetch(`/api/learners/${id}`, { method: 'DELETE' }).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
    }),
  wordHelp: (storyId: string, index: number) =>
    fetch(`/api/stories/${storyId}/words/${index}`).then(json<components['schemas']['WordHelpOut']>),
  letterAudioUrl: (lang: Language, unit: string) => `/api/letters/${lang}/${encodeURIComponent(unit)}/audio`,
  quest: (id: string, lang: Language) => fetch(`/api/learners/${id}/quest/${lang}`).then(json<Quest>),
  growth: (id: string, lang: Language) => fetch(`/api/learners/${id}/growth/${lang}`).then(json<Growth>),
  setPlan: (id: string, days_per_week: number, reading_time: number) =>
    fetch(`/api/learners/${id}/plan`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ days_per_week, reading_time }),
    }).then(json<Learner>),
  planCalendarUrl: (id: string) => `/api/learners/${id}/plan.ics`,
  planEvent: (id: string) => fetch(`/api/learners/${id}/plan/event`).then(json<components['schemas']['PlanEventOut']>),
  closeLetters: (learnerId: string, language: Language, results: Record<string, boolean>) =>
    fetch(`/api/learners/${learnerId}/letters/close`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ language, results }),
    }).then(json<CloseResult>),
  narration: (storyId: string) =>
    fetch(`/api/stories/${storyId}/narration`).then(json<components['schemas']['NarrationSentence'][]>),
  // one part of "read to me" (0: what the story is about, when it has a title), so reading starts early
  narrationPart: (storyId: string, i: number) =>
    fetch(`/api/stories/${storyId}/narration/${i}`).then(json<components['schemas']['NarrationSentence']>),
  mathsStart: (learner_id: string, language: Language) =>
    fetch('/api/maths/start', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ learner_id, language }),
    }).then(json<components['schemas']['MathsOut']>),
  mathsAnswer: (id: string, answer: number) =>
    fetch(`/api/maths/${id}/answer`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ answer }),
    }).then(json<components['schemas']['MathsResult']>),
  mathsAudioUrl: (id: string) => `/api/maths/${id}/audio`,
  mathsJudge: (id: string, catRight: boolean) =>
    fetch(`/api/maths/${id}/judge`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ cat_right: catRight }),
    }).then(json<components['schemas']['MathsJudgeOut']>),
  teachStart: (learnerId: string, lang: Language) =>
    fetch(`/api/learners/${learnerId}/teach/${lang}`, { method: 'POST' }).then(json<components['schemas']['TeachOut']>),
  teachNarration: (id: string) =>
    fetch(`/api/teach/${id}/narration`).then(json<components['schemas']['NarrationSentence'][]>),
  teachWordAudioUrl: (id: string, index: number) => `/api/teach/${id}/words/${index}/audio`,
  teachHints: (id: string) => fetch(`/api/teach/${id}/hints`).then(json<{ left: number[] }>),
  teachTap: (id: string, index: number) =>
    fetch(`/api/teach/${id}/tap`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ index }),
    }).then(json<components['schemas']['TeachTapOut']>),
  praiseUrl: (lang: Language, tier: 'great' | 'good' | 'try') => `/api/praise/${lang}/${tier}`,
  history: (id: string) => fetch(`/api/learners/${id}/stories`).then(json<components['schemas']['HistoryItemOut'][]>),
  historyStory: (id: string, storyId: string) =>
    fetch(`/api/learners/${id}/stories/${storyId}`).then(json<components['schemas']['HistoryStoryOut']>),
  insights: (id: string, lang: Language) =>
    fetch(`/api/learners/${id}/insights/${lang}`).then(json<components['schemas']['InsightsOut']>),
  skills: (id: string, lang: Language) =>
    fetch(`/api/learners/${id}/skills/${lang}`).then(json<components['schemas']['SkillGraphOut']>),
  storyGloss: (storyId: string) => fetch(`/api/stories/${storyId}/gloss`).then(json<components['schemas']['GlossOut']>),
  historyGloss: (learnerId: string, storyId: string) =>
    fetch(`/api/learners/${learnerId}/stories/${storyId}/gloss`).then(json<components['schemas']['GlossOut']>),
  clapRound: (id: string, lang: Language) =>
    fetch(`/api/learners/${id}/clap/${lang}`).then(json<components['schemas']['ClapWordOut'][]>),
  clapAudioUrl: (id: string, lang: Language, word: string) => `/api/learners/${id}/clap/${lang}/audio/${encodeURIComponent(word)}`,
  clapAnswer: (id: string, lang: Language, word: string, taps: number) =>
    fetch(`/api/learners/${id}/clap/${lang}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ word, taps }),
    }).then(json<components['schemas']['ClapResult']>),
  mathsProgress: (id: string, lang: Language) =>
    fetch(`/api/learners/${id}/maths/${lang}`).then(json<components['schemas']['MathsProgressOut']>),
  summary: (id: string, lang: Language) => fetch(`/api/learners/${id}/summary/${lang}`).then(json<{ ne: string; en: string }>),
  warm: (id: string) => fetch(`/api/learners/${id}/warm`, { method: 'POST' }).then(json<Record<string, string>>),
  dashboard: (id: string) => fetch(`/api/learners/${id}/dashboard`).then(json<components['schemas']['DashboardOut']>),
  activities: (id: string, lang: Language) =>
    fetch(`/api/learners/${id}/activities/${lang}`).then(json<components['schemas']['ActivitiesOut']>),
  family: () => fetch('/api/family').then(json<components['schemas']['FamilyOut']>),
  googleSignIn: (credential: string) =>
    fetch('/api/auth/google', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ credential }),
    }).then(json<components['schemas']['FamilyOut']>),
  signOut: () => fetch('/api/auth/signout', { method: 'POST' }).then(json<components['schemas']['FamilyOut']>),
  joinFamily: (code: string) =>
    fetch('/api/family/join', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code }),
    }).then(json<components['schemas']['FamilyOut']>),
  themes: () => fetch('/api/themes').then(json<components['schemas']['ThemeOptionOut'][]>),
  setControls: (id: string, controls: components['schemas']['ControlsIn']) =>
    fetch(`/api/learners/${id}/controls`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(controls),
    }).then(json<Learner>),
  setProfile: (id: string, body: components['schemas']['ProfileIn']) => // only the fields sent change
    fetch(`/api/learners/${id}/profile`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }).then(json<Learner>),
  setDailyMinutes: (id: string, daily_minutes: number) => // 0 = no limit, up to 240
    fetch(`/api/learners/${id}/settings`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ daily_minutes }),
    }).then(json<Learner>),
  anchorAudioUrl: (storyId: string, index: number, k: number) => `/api/stories/${storyId}/words/${index}/anchors/${k}/audio`,
  wordAudioUrl: (storyId: string, index: number) => `/api/stories/${storyId}/words/${index}/audio`,
  retryWord: (storyId: string, index: number, audio: Blob, styles: string[] = [], trigger = 'tap') => {
    const form = new FormData()
    form.append('audio', audio, audio.type.includes('mp4') ? 'word.mp4' : 'word.webm')
    form.append('styles', styles.join(','))
    form.append('trigger', trigger)
    return fetch(`/api/stories/${storyId}/words/${index}/read`, { method: 'POST', body: form }).then(
      json<components['schemas']['RetryOut']>,
    )
  },
  nepaliName: (en: string) =>
    fetch(`/api/name/nepali?en=${encodeURIComponent(en)}`).then(json<components['schemas']['NepaliNameOut']>),
  createLearner: (body: components['schemas']['LearnerCreate']) =>
    fetch('/api/learners', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }).then(json<Learner>),
  startSession: (learner_id: string, language: Language, theme?: string) =>
    fetch('/api/session/start', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ learner_id, language, theme: theme ?? null }),
    }).then(json<Story>),
  choices: (learnerId: string, lang: Language) =>
    fetch(`/api/learners/${learnerId}/choices/${lang}`).then(json<components['schemas']['ChoiceOut'][]>),
  story: (id: string) => fetch(`/api/stories/${id}`).then(json<Story>),
  // today's story opened but not finished: reopened instead of a new choice (UX_AUDIT §9 B2)
  currentStory: (learnerId: string, lang: Language) =>
    fetch(`/api/learners/${learnerId}/current/${lang}`).then(json<Story | null>),
  // UX-G: did they understand? Questions are written while the child reads.
  questions: (storyId: string) =>
    fetch(`/api/stories/${storyId}/questions`).then(
      json<{ k: number; question: string; options: { word: string; picture_url?: string | null }[] }[]>,
    ),
  questionAudioUrl: (storyId: string, k: number) => `/api/stories/${storyId}/questions/${k}/audio`,
  answerQuestion: (storyId: string, k: number, choice: string) =>
    fetch(`/api/stories/${storyId}/questions/${k}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ choice }),
    }).then(json<{ correct: boolean; sentence: number; first_try: boolean }>),
  closeSession: (story_id: string) =>
    fetch('/api/session/close', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ story_id }),
    }).then(json<CloseResult>),
  // Audio is scored in memory on the server and never stored.
  read: (storyId: string, audio: Blob, durationS: number, paused: number[] = []) => {
    const form = new FormData()
    form.append('story_id', storyId)
    form.append('duration_s', String(Math.max(0.5, durationS)))
    form.append('paused', paused.join(','))
    form.append('audio', audio, audio.type.includes('mp4') ? 'read.mp4' : 'read.webm')
    return fetch('/api/session/read', { method: 'POST', body: form }).then(json<ReadResult>)
  },
}

// The quest path (athena/quest.py, GET /api/learners/{id}/quest/{lang}): from where the letter
// game placed the child, through letter levels, bigger stories and faster reading.
export type MapUnit = { unit: string; state: 'mastered' | 'practicing' | 'unseen' | 'excluded' }
export type QuestStop = { kind: 'start' | 'letters' | 'stories' | 'speed'; n: number; done: boolean; locked: boolean; units: MapUnit[] }
export type Quest = { current: number; stops: QuestStop[] }

// How a child has grown since the letter game (athena/growth.py), and the parent's plan.
export type Growth = {
  readings: number
  since: number | null
  start: { mastered: number; level: number }
  now: { mastered: number; level: number }
  total: number
  speed_start: number | null
  speed_now: number | null
  benchmark: number
  timeline: { day: string; mastered: number; level: number; wcpm?: number | null; accuracy?: number | null }[]
  days_per_week: number
  reading_time: number // minutes after midnight
  understood: number // story questions right on the first tap ...
  asked: number // ... of this many (UX-G)
}
