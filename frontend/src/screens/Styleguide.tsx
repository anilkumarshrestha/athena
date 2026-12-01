import { useState, type ReactNode } from 'react'
import type { Story } from '../api'
import { DotLoader } from '../components/DotLoader'
import { MasteryGrid } from '../components/MasteryGrid'
import { LevelUpCard, StageBadge, type Stage } from '../components/StageBadge'
import { RecordButton, StoryCard } from '../components/StoryCard'
import { StoryWait } from '../components/StoryWait'
import { UnitChip } from '../components/UnitChip'
import { VerifierLog } from '../components/VerifierLog'
import { WordToken, type Outcome } from '../components/WordToken'
import { SpeakButton } from '../components/SpeakButton'
import { phraseUrl } from '../speech'
import { TodayPath } from '../components/TodayPath'
import { QuestionCard } from '../components/QuestionCard'
import { PandaLoader, RedPanda } from '../components/RedPanda'
import { TimeUp } from '../components/TimeUp'
import { PictureHint } from '../components/PictureHint'
import { QuestPath } from '../components/QuestPath'
import { FriendsInput } from '../components/FriendsInput'
import { ClapIcon } from '../components/ClapIcon'
import { Celebration } from '../components/Celebration'
import { Tabs } from '../components/Tabs'
import { Stat } from '../components/Stat'
import { jingle } from '../sound'
import { SwitchReaders } from '../components/SwitchReaders'
import type { Friend } from '../profileChoices'
import type { Step } from '../today'

// DESIGN.md §6: every signature component, every state, on dummy data.
// Screens compose these; if it is not here, it is not in the system yet.

const SWATCHES: [string, string][] = [
  ['paper', 'bg-paper'],
  ['paper-sunken', 'bg-paper-sunken'],
  ['card', 'bg-card'],
  ['line', 'bg-line'],
  ['line-strong', 'bg-line-strong'],
  ['ink', 'bg-ink'],
  ['ink-2', 'bg-ink-2'],
  ['ink-3', 'bg-ink-3'],
  ['ink-4', 'bg-ink-4'],
  ['primary', 'bg-primary'],
  ['primary-soft', 'bg-primary-soft'],
  ['crimson', 'bg-crimson'],
  ['correct', 'bg-correct'],
  ['substituted', 'bg-substituted'],
  ['omitted', 'bg-omitted'],
  ['selfcorrected', 'bg-selfcorrected'],
  ['inserted', 'bg-inserted'],
]

const OUTCOMES: Outcome[] = ['pending', 'correct', 'substituted', 'omitted', 'self_corrected']

const NE_LINE: [string, Outcome][] = [
  ['सीता', 'correct'],
  ['खेतमा', 'correct'],
  ['गई।', 'self_corrected'],
  ['त्यहाँ', 'substituted'],
  ['सानो', 'correct'],
  ['बाख्रा', 'omitted'],
  ['थियो।', 'pending'],
]

const EN_LINE: [string, Outcome][] = [
  ['Sam', 'correct'],
  ['sat', 'correct'],
  ['in', 'omitted'],
  ['the', 'self_corrected'],
  ['ship.', 'substituted'],
]

const c = (s: string) => s.split(' ').map((u) => 'c:' + u)
const NE_ALL = c('अ आ इ ई उ ऊ ए ऐ ओ औ क ख ग घ च छ ज झ ट ठ ड ढ ण त थ द ध न प फ ब भ म य र ल व श ष स ह')
const NE_MASTERED = [...NE_ALL, ...'ा ि ी ु ू े ै ो ं ँ ्'.split(' ').map((m) => 'm:' + m), 'k:त्र']
const NE_PRACTICING = ['c:ढ', 'c:ष', 'c:ऋ', 'm:ृ']
const NE_EXCLUDED = ['c:ङ', 'c:ञ']
const NE_CHANGED = { 'c:ढ': 'demoted', 'm:ू': 'promoted' } as const

const EN_MASTERED = [...'s a t p i n m d g o sh'.split(' ').map((g) => 'g:' + g), 'w:a', 'w:the', 'w:i']
const EN_PRACTICING = ['g:c', 'g:k', 'g:ck']

const SAMPLE_STORY: Story = {
  id: 'demo',
  learner_id: 'sita',
  language: 'ne',
  theme: 'goat in the field',
  title: 'सानो बाख्रा',
  sentences: ['सीता खेतमा गई।', 'त्यहाँ एउटा सानो बाख्रा थियो।', 'बाख्राले घाँस खायो।'],
  display: [], // empty: StoryCard falls back to splitting sentences
  letters: [], // letter mode only
  outcome: 'verified',
  units_used: ['c:स', 'm:ी', 'c:त', 'c:ख', 'm:े', 'c:म', 'c:ग', 'c:ब', 'm:ा', 'k:ख्र', 'c:थ', 'm:ि', 'c:य', 'm:ो', 'c:घ', 'm:ँ'],
  attempts: [
    {
      n: 1,
      title: 'सानो बाख्रा',
      sentences: ['सीता क्षेत्रमा गई।', 'त्यहाँ एउटा सुन्दर बाख्रा थियो।', 'बाख्राले फूल खायो।'],
      violations: [
        { word: 'क्षेत्रमा', unit: 'k:क्ष', index: 3, reason: 'not mastered' },
        { word: 'सुन्दर', unit: 'k:न्द', index: 7, reason: 'not mastered' },
        { word: 'फूल', unit: 'm:ू', index: 11, reason: 'not mastered' },
      ],
      ms: 1240,
      model: 'gemini-3-flash',
    },
    {
      n: 2,
      title: 'सानो बाख्रा',
      sentences: ['सीता खेतमा गई।', 'त्यहाँ एउटा सानो बाख्रा थियो।', 'बाख्राले घाँस खायो।'],
      violations: [],
      ms: 980,
      model: 'gemini-3-flash',
    },
  ],
  total_latency_ms: 2220,
  image_status: 'pending',
  image_url: null,
  image_latency_ms: null,
}

const STAGES: Stage[] = [
  { n: 1, name: 'Level 1', next_name: 'Level 2', mastered: 4, start: 0, next_at: 7, total: 69 },
  { n: 2, name: 'Level 2', next_name: 'Level 3', mastered: 12, start: 7, next_at: 14, total: 69 },
  { n: 5, name: 'Level 5', next_name: 'Level 6', mastered: 30, start: 28, next_at: 35, total: 69 },
  { n: 7, name: 'Level 7', next_name: 'Level 8', mastered: 48, start: 41, next_at: 48, total: 69 },
  { n: 10, name: 'Level 10', next_name: null, mastered: 66, start: 62, next_at: 69, total: 69 },
]

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="border-t border-line py-8">
      <h2 className="mb-6 text-h2 font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function Panel({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="rounded-md border border-line bg-card p-4">
      {label && <div className="mb-3 text-caption text-ink-3">{label}</div>}
      {children}
    </div>
  )
}

export function Styleguide() {
  const [tapped, setTapped] = useState<string | null>(null)
  const [claps, setClaps] = useState(0)
  const [cheer, setCheer] = useState(0)
  const [friends, setFriends] = useState<Friend[]>([
    { name_ne: 'रीता', name_en: 'Rita', gender: 'girl' },
    { name_ne: 'हरि', name_en: 'Hari1', gender: 'unspecified' }, // invalid English: the cross + message
  ])

  return (
    <main className="mx-auto box-content max-w-page px-4 py-8 md:px-8">
      <header className="mb-8">
        <h1 className="m-0 text-display font-semibold">Athena styleguide</h1>
        <p className="mt-2 text-body text-ink-3">
          DESIGN.md §6 components on dummy data. Use your browser's print preview to check grayscale.
        </p>
      </header>

      <Section id="color" title="Color">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {SWATCHES.map(([name, cls]) => (
            <div key={name} className="overflow-hidden rounded-md border border-line bg-card">
              <div className={`h-12 ${cls}`} />
              <div className="px-2 py-1.5 font-mono text-caption text-ink-2">{name}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section id="type" title="Type">
        <div className="grid gap-4 md:grid-cols-2">
          <Panel label="story-xl · Baloo 2">
            <p className="m-0 font-story-ne text-story-xl font-medium">क्षेत्र श्री कृषि फूल</p>
          </Panel>
          <Panel label="story-xl · Andika">
            <p className="m-0 font-story-en text-story-xl">a g ship Ill1</p>
          </Panel>
          <Panel label="adult scale · IBM Plex">
            <div className="text-display font-semibold">display 32</div>
            <div className="text-h2 font-semibold">h2 20 · शीर्षक</div>
            <div className="text-h3 font-semibold">h3 16</div>
            <div className="text-body">body 14 · बच्चाले क्षेत्र पढ्यो</div>
            <div className="text-caption text-ink-3">caption 12</div>
          </Panel>
          <Panel label="mono · stat">
            <div className="font-mono text-stat tabular-nums">0.00%</div>
            <div className="font-mono text-mono text-ink-2">attempt 2 · 980 ms · 0 violations</div>
          </Panel>
        </div>
      </Section>

      <Section id="word" title="WordToken (§6.1)">
        <div className="grid gap-4 md:grid-cols-2">
          <Panel label="outcomes · ne">
            <div className="flex flex-wrap gap-x-8 gap-y-4 text-story-md">
              {OUTCOMES.map((o) => (
                <span key={o} className="flex flex-col items-start">
                  <WordToken text="क्षेत्र" lang="ne" outcome={o} />
                  <span className="font-ui text-caption text-ink-3">{o}</span>
                </span>
              ))}
            </div>
          </Panel>
          <Panel label="outcomes · en">
            <div className="flex flex-wrap gap-x-8 gap-y-4 text-story-md">
              {OUTCOMES.map((o) => (
                <span key={o} className="flex flex-col items-start">
                  <WordToken text="ship" lang="en" outcome={o} />
                  <span className="font-ui text-caption text-ink-3">{o}</span>
                </span>
              ))}
            </div>
          </Panel>
          <Panel label="after reading · tap a word">
            <p className="story-spacing m-0 text-story-md">
              {NE_LINE.map(([w, o], i) => (
                <span key={i}>
                  {i > 0 && ' '}
                  <WordToken text={w} lang="ne" outcome={o} onTap={() => setTapped(w)} />
                </span>
              ))}
            </p>
            <div className="mt-2 font-mono text-caption text-ink-3">tapped: {tapped ?? '—'}</div>
          </Panel>
          <Panel label="tile · tap the word (teach the buddy)">
            <p className="m-0 flex flex-wrap gap-2 text-story-md">
              {NE_LINE.map(([w], i) => (
                <WordToken key={i} look="tile" text={w} lang="ne"
                  outcome={i === 1 ? 'self_corrected' : i === 3 ? 'substituted' : 'pending'}
                  active={i === 0} onTap={() => setTapped(w)} />
              ))}
              <WordToken look="tile" text="गयो" lang="ne" />
            </p>
            <div className="mt-2 font-mono text-caption text-ink-3">active · caught · shown · flat (no onTap)</div>
          </Panel>
          <Panel label="active word">
            <p className="story-spacing m-0 text-story-md">
              {EN_LINE.map(([w], i) => (
                <span key={i}>
                  {i > 0 && ' '}
                  <WordToken text={w} lang="en" active={i === 2} />
                </span>
              ))}
            </p>
          </Panel>
        </div>
      </Section>

      <Section id="chip" title="UnitChip (§6.2)">
        <div className="grid gap-4 md:grid-cols-2">
          <Panel label="sm · states">
            <div className="flex flex-wrap gap-2">
              <UnitChip unit="c:क" state="mastered" />
              <UnitChip unit="c:ढ" state="practicing" />
              <UnitChip unit="c:ङ" state="unseen" />
              <UnitChip unit="c:ञ" state="excluded" />
              <UnitChip unit="m:ु" state="mastered" />
              <UnitChip unit="k:क्ष" state="practicing" />
              <UnitChip unit="g:igh" state="mastered" lang="en" />
              <UnitChip unit="g:a_e" state="unseen" lang="en" />
              <UnitChip unit="w:said" state="mastered" lang="en" />
            </div>
          </Panel>
          <Panel label="sm · changed">
            <div className="flex flex-wrap gap-3">
              <UnitChip unit="m:ू" state="mastered" changed="promoted" />
              <UnitChip unit="c:ढ" state="practicing" changed="demoted" />
            </div>
          </Panel>
          <Panel label="lg · child">
            <div className="flex flex-wrap gap-3">
              <UnitChip unit="c:क" state="mastered" size="lg" />
              <UnitChip unit="c:ढ" state="practicing" size="lg" changed="demoted" />
              <UnitChip unit="c:ङ" state="unseen" size="lg" />
              <UnitChip unit="c:ञ" state="excluded" size="lg" />
              <UnitChip unit="g:sh" state="mastered" size="lg" lang="en" />
            </div>
          </Panel>
        </div>
      </Section>

      <Section id="grid" title="MasteryGrid (§6.3)">
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel label="ne · sm · 2 excluded, 4 practicing, 2 changed">
            <MasteryGrid
              lang="ne"
              mastered={NE_MASTERED}
              practicing={NE_PRACTICING}
              excluded={NE_EXCLUDED}
              changed={NE_CHANGED}
            />
          </Panel>
          <Panel label="en · sm">
            <MasteryGrid lang="en" mastered={EN_MASTERED} practicing={EN_PRACTICING} />
          </Panel>
          <Panel label="ne · lg · child">
            <MasteryGrid
              lang="ne"
              size="lg"
              mastered={NE_MASTERED}
              practicing={NE_PRACTICING}
              excluded={NE_EXCLUDED}
              changed={NE_CHANGED}
            />
          </Panel>
        </div>
      </Section>

      <Section id="log" title="VerifierLog (§6.4)">
        <VerifierLog story={SAMPLE_STORY} />
      </Section>

      <Section id="story" title="StoryCard (§6.5)">
        <StoryCard
          lang="ne"
          title={SAMPLE_STORY.title}
          sentences={SAMPLE_STORY.sentences}
          imageStatus="pending"
          footer={<RecordButton />}
        />
      </Section>

      <Section id="stage" title="StageBadge (reading level) + LevelUpCard (§6.7, §6.8)">
        <div className="grid gap-4 md:grid-cols-2">
          <Panel label="compact">
            <div className="flex flex-wrap gap-2 text-small">
              {STAGES.map((st) => (
                <StageBadge key={st.n} stage={st} lang="ne" />
              ))}
            </div>
          </Panel>
          <Panel label="full (ne: letters, en: sounds)">
            <div className="grid gap-6 sm:grid-cols-2">
              <StageBadge stage={STAGES[1]} lang="ne" variant="full" />
              <StageBadge stage={STAGES[4]} lang="en" variant="full" />
            </div>
          </Panel>
          <Panel label="LevelUpCard">
            <LevelUpCard before={STAGES[0]} after={STAGES[1]} sizeUp learned={['c:क', 'm:ि']} lang="ne" />
          </Panel>
        </div>
      </Section>

      <Section id="speak" title="SpeakButton (§6.11)">
        <Panel label="replays a fixed spoken line (athena/phrases.py); 64px, or 76px as core">
          <div className="flex items-center gap-4">
            <SpeakButton urls={[phraseUrl('ne', 'which_story')]} />
            <SpeakButton urls={[phraseUrl('en', 'which_story')]} size="core" />
            <span className="font-story-ne text-child-title font-bold">आज कुन कथा पढ्ने?</span>
          </div>
        </Panel>
      </Section>

      <Section id="today" title="TodayPath + StepDots (§6.12)">
        <div className="grid gap-4 md:grid-cols-3">
          {([[], ['warmup'], ['warmup', 'story', 'game']] as Step[][]).map((done) => (
            <Panel key={done.length} label={`${done.length} of 3 done`}>
              <TodayPath learnerId="sita" today={{ date: '', lang: 'ne', game: 'clap', done, learned: [], words: 0 }} />
            </Panel>
          ))}
        </div>
      </Section>

      <Section id="red-panda" title="RedPanda (§6.27)">
        <Panel label="Pip: neutral, thinking (every wait on a child screen), waving (onboarding hello), cheering (Done), surprise, sleeping (time limit); sm / md / lg">
          <div className="flex flex-wrap items-end gap-6">
            {(['neutral', 'thinking', 'waving', 'cheering', 'surprise', 'sleeping'] as const).map((m) => (
              <div key={m} className="flex flex-col items-center gap-2">
                <div className="flex items-end gap-3">
                  <RedPanda mood={m} size="sm" />
                  <RedPanda mood={m} size="md" />
                  <RedPanda mood={m} size="lg" />
                </div>
                <span className="text-small text-ink-3">{m}</span>
              </div>
            ))}
            <PandaLoader label="Writing your story" />
          </div>
        </Panel>
        <Panel label="TimeUp: the parent's daily limit, the red panda asleep">
          <div className="max-w-story"><TimeUp lang="en" /></div>
        </Panel>
      </Section>

      <Section id="picture-hint" title="PictureHint (§6.26)">
        <Panel label="once per device, under the child's home bar, pointing up at the picture">
          <PictureHint onDone={() => {}} />
        </Panel>
      </Section>

      <Section id="book" title="StoryCard as a book: BookPages (§6.25)">
        <Panel label="a long story (size 5): pages that turn; wide landscape screens open the book, picture left">
          <div className="h-160 overflow-hidden rounded-lg border border-line">
            <StoryCard
              fit
              lang="en"
              title="The Lost Hen"
              imageUrl="/api/pictures/en/hen"
              sentences={[
                'Mum has a red hen.', 'One day the hen is lost!', 'Sam looks in the shed.', 'The hen is not in the shed.',
                'Sam looks in the pen.', 'The hen is not in the pen.', 'Then Sam hears a cluck.', 'The hen is in a big box!',
                'Sam hugs the hen.', 'Mum is glad.',
              ]}
              footer={<span className="text-body text-ink-3">(the reading bar)</span>}
            />
          </div>
        </Panel>
      </Section>

      <Section id="questions" title="QuestionCard (§6.17)">
        <Panel label="1: pictures (words this child can't read yet); 2: words only (the usual case). Dog, then cat, are right">
          <div className="max-w-story">
            <QuestionCard
              storyId="styleguide"
              lang="en"
              buddyPic="/api/pictures/en/cat"
              sentences={['Sam had a cat.', 'Sam ran to the dog.']}
              questions={[
                { k: 0, question: 'Who did Sam run to?', options: ['cat', 'dog', 'cow'].map((w) => ({ word: w, picture_url: `/api/pictures/en/${w}` })) },
                { k: 1, question: 'What did Sam have?', options: ['hen', 'cat', 'fish'].map((w) => ({ word: w })) },
              ]}
              answer={async (_s, k, choice) => ({ correct: choice === (k === 0 ? 'dog' : 'cat'), sentence: k === 0 ? 1 : 0, first_try: true })}
            />
          </div>
        </Panel>
      </Section>

      <Section id="quest" title="QuestPath (§6.14)">
        <Panel label="scenery; start + done = gold medals; current = child's picture (tap = today's reading); bigger stories done early; locked; no 'Level N'">
          <div className="h-160 max-w-story">
            <QuestPath
              lang="ne"
              learnerId="sita"
              avatarUrl="/avatars/fox.jpg"
              numbers
              today={{ date: '', lang: 'ne', game: 'clap', done: ['warmup'], learned: [], words: 0 }}
              quest={{
                current: 2,
                stops: [
                  { kind: 'start', n: 4, done: true, locked: false, units: [{ unit: 'c:क', state: 'mastered' }, { unit: 'c:ख', state: 'mastered' }] },
                  { kind: 'letters', n: 4, done: true, locked: false, units: [{ unit: 'c:ग', state: 'mastered' }] },
                  { kind: 'letters', n: 5, done: false, locked: false, units: [{ unit: 'c:ट', state: 'practicing' }, { unit: 'm:ि', state: 'unseen' }] },
                  { kind: 'stories', n: 2, done: true, locked: false, units: [] },
                  { kind: 'letters', n: 6, done: false, locked: true, units: [{ unit: 'c:थ', state: 'unseen' }] },
                  { kind: 'speed', n: 20, done: false, locked: true, units: [] },
                ],
              }}
            />
          </div>
        </Panel>
      </Section>

      <Section id="friends" title="FriendsInput (§6.18)">
        <div className="grid gap-4 md:grid-cols-2">
          <Panel label="child · onboarding">
            <FriendsInput value={friends} onChange={setFriends} />
          </Panel>
          <Panel label="adult · For grown-ups">
            <FriendsInput size="adult" value={friends.slice(0, 1)} onChange={() => {}} />
          </Panel>
        </div>
      </Section>

      <Section id="clap" title="ClapIcon (§6.19)">
        <div className="flex flex-wrap items-center gap-8">
          <button type="button" onPointerDown={() => setClaps((c) => c + 1)} aria-label="Clap"
            className="flex size-44 items-center justify-center rounded-full border-4 border-b-8 border-coral-edge bg-coral text-on-primary transition-transform duration-75 active:translate-y-1 active:border-b-4">
            <ClapIcon size={88} clap={claps} />
          </button>
          <div className="flex min-h-8 items-center gap-2" aria-label={`${claps} taps`}>
            {Array.from({ length: Math.min(claps, 4) }, (_, k) => <span key={k} aria-hidden="true" className="animate-chip-pulse text-child-title leading-none">👏</span>)}
          </div>
          <ClapIcon size={30} className="text-coral-edge" />
        </div>
      </Section>

      <Section id="switchreaders" title="SwitchReaders (§6.20)">
        <div className="grid gap-4 md:grid-cols-3">
          <Panel label="one sibling">
            <SwitchReaders from={{ id: 'a', avatarUrl: '/avatars/fox.jpg' }} to={[{ id: 'b', avatarUrl: '/avatars/panda.jpg' }]} />
          </Panel>
          <Panel label="three siblings">
            <SwitchReaders from={{ id: 'a', avatarUrl: '/avatars/fox.jpg' }}
              to={[{ id: 'b', avatarUrl: '/avatars/panda.jpg' }, { id: 'c', avatarUrl: '/avatars/tiger.jpg' }, { id: 'd', avatarUrl: '/avatars/hen.jpg' }]} />
          </Panel>
          <Panel label="only child">
            <SwitchReaders from={{ id: 'a', avatarUrl: '/avatars/fox.jpg' }} to={[]} />
          </Panel>
        </div>
      </Section>

      <Section id="celebration" title="Celebration (§6.21)">
        <button type="button" onClick={() => setCheer((c) => c + 1)}
          className="flex min-h-tap-core items-center rounded-2xl border-2 border-b-4 border-sun-edge bg-sun-soft px-6 text-child-label font-bold text-ink active:translate-y-1">
          <span className="font-story-ne">धेरै राम्रो!</span>&nbsp;·&nbsp;<span className="font-story-en">Great reading!</span>
        </button>
        <button type="button" onClick={() => jingle('story_done', 0.5)}
          className="flex min-h-tap-core items-center rounded-2xl border-2 border-b-4 border-line bg-card px-6 text-child-label font-bold text-ink active:translate-y-1">
          story_done jingle
        </button>
        {cheer > 0 && <Celebration key={cheer} buddyPic="/api/pictures/ne/बिरालो" />}
      </Section>

      <Section id="tabs" title="Tabs and Stat (§6.22, §6.23)">
        <TabsDemo />
      </Section>

      <Section id="storywait" title="StoryWait (§6.9)">
        <StoryWait
          lang="ne"
          choice={{ theme: 'goat', label_ne: 'हराएको खसी', label_en: 'The lost goat', picture_url: '/api/pictures/ne/खसी', ready: false }}
          units={[
            { unit: 'c:क', state: 'practicing', streak: 0, seen: 2, cooldown: 0 },
            { unit: 'm:ि', state: 'practicing', streak: 1, seen: 3, cooldown: 0 },
            { unit: 'c:म', state: 'mastered', streak: 3, seen: 9, cooldown: 0 },
            { unit: 'c:ल', state: 'mastered', streak: 5, seen: 12, cooldown: 0 },
          ]}
        />
      </Section>

      <Section id="misc" title="Loaders">
        <Panel>
          <DotLoader />
        </Panel>
      </Section>
    </main>
  )
}

function TabsDemo() {
  const [tab, setTab] = useState<'today' | 'progress' | 'stories' | 'settings'>('today')
  const [lang, setLang] = useState<'ne' | 'en'>('ne')
  return (
    <Panel>
      <Tabs label="Sections" value={tab} onChange={setTab} className="mb-4" tabs={[
        { id: 'today', label: 'Today' }, { id: 'progress', label: 'Progress' },
        { id: 'stories', label: 'Stories', count: 12 }, { id: 'settings', label: 'Settings' },
      ]} />
      <Tabs size="sm" label="Language" value={lang} onChange={setLang} className="mb-4"
        tabs={[{ id: 'ne', label: 'नेपाली पढाइ' }, { id: 'en', label: 'English reading' }]} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Stories" value="5" />
        <Stat label="Words read" value="312" />
        <Stat label="Accuracy" value="86%" />
        <Stat label="Letters mastered" value="24 / 69" hint="4 more to Level 5" />
      </div>
    </Panel>
  )
}
