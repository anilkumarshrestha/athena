# Athena UX audit: does Athena solve the problem for the child?

Audit 2026-11-22. Status updated 2026-11-27: most of it is built (see the Status columns and §9).
This file holds the goal, the problems, the voice and tone, the child journey, the findings and the backlog. Once we've iterated on it, the rules in §7 (Voice and tone) and §8 (Child journey) move into [DESIGN.md](../DESIGN.md), along with the new touch-target rule.

**Decisions so far**
- No extra tests in onboarding. The goal comes from the letter game result plus age, and the parent confirms it.
- Consistency is shown as **weekly reading days that never reset** ("4 reading days this week"). No streaks.
- Opening the app goes **straight to the last child**; **switching child is behind the grown-up gate** (§8.1). Learned from Duolingo ABC.
- Understanding is checked with **spoken questions answered by tapping pictures** after each story (§8.5).
- **Every tap on the child surface makes a sound** (§8.6).
- Child touch targets: **76px** (about 2×2 cm) for core actions, 64px minimum for everything else (DESIGN.md §4).

---

## 1. Summary

Athena's engine is strong. Stories are verified word by word, reading aloud is scored per word, letters are mastered on evidence, and re-teaching opens on confusion. What is missing is the loop *around* the engine, the part that makes a child actually learn to read over weeks:

1. **No proof of learning.** The app shows where a child is today, never how far they have come or how they compare with a reading benchmark.
2. **The child can't see where they are going.** "Level 4" is a percentage of the teaching order. Nothing shows a 5-year-old what a level contains or what comes next.
3. **Pre-readers can't use it alone.** Most instructions are text only, but the app is meant to be used by the child after a parent sets it up.
4. **Nothing brings the family back.** There is no plan, schedule, reminder or weekly summary, and no clear "done for today".
5. **Adult content leaks onto child screens**, and some child controls are too small.

The fix is not more features inside the reading screen. It is a short daily routine for the child (Today → Done), a concrete map of their progress, a voice that speaks every instruction, and a parent loop of plan → weekly growth → one thing to do at home.

---

## 2. Goal

> **Every child aged 4–10 who reads with Athena for about 10 minutes on most days learns to read on their own in Nepali and/or English**: first every letter and vowel sign, then connected text at a fluent pace. Families see the proof as growth, not as time spent.

How we know it worked:

| Outcome | Measure | Target |
|---|---|---|
| Decoding | Letters, vowel signs and sounds mastered (existing mastery model) | Whole Nepali teaching order; English phonics sequence |
| Fluency | Words correct per minute (WCPM) on a fresh story | Nepali: 45 WCPM with 80% comprehension by grade 3 (Nepal national benchmark, EGRA). English: Hasbrouck & Tindal 50th percentile for the child's grade |
| Growth | Start (letter game) → now | Visible to the parent every week |
| Habit | Reading days per week | The days the parent planned (default 5) |
| Wellbeing | Child ends sessions on a success; never shamed | 100% of sessions end on DoneForToday or a calm limit screen |

---

## 3. Problems to solve to reach the goal

| # | Problem | Why it blocks the goal | Evidence in the app at audit time | Status (2026-11-27) |
|---|---|---|---|---|
| P1 | **Families can't see improvement.** | Parents keep using what they can see working. Without proof we also can't claim impact. | No level history (`athena/stages.py` is a snapshot). The letter game is never re-run. Only growth shown: 14-day first-vs-last words/min (`athena/insights.py:157-181`). No benchmark, though age is collected. | ✅ GrowthCard (start → now, level line, speed vs a guide), "understood N of M". Open: 2-weekly letter-game check-in (C15) |
| P2 | **The child can't see direction.** | Goal-gradient: effort rises when the goal is visible and near. Under 6, abstract goals aren't understood (NN/g). | Level 1–10 = 10% steps of `progression.SEQUENCE`, explained to the child nowhere. Maths path and "next letters" are adult-only (`SkillGraph.tsx`, `/mastery`). | ✅ Quest home: locked stops ahead, the child on the map, no level numbers under 9 |
| P3 | **Pre-readers can't follow text-only instructions.** | The child uses the app alone after onboarding. Most under-5s can't read and may not turn sound on (Google, Building for Kids). | Text-only: all 13 onboarding questions, home tile names, "Who's reading today?", "Which story today?", LevelUpCard, the time-limit screen, Teach and Maths bubbles. TODO item 6 ("spoken guidance for pre-readers") was skipped. | ✅ Fixed spoken phrases, SpeakButton, auto-speak on every child screen, tap sounds. Open: native review of the newest Nepali lines |
| P4 | **Nothing builds a routine.** | Short, frequent practice is one of only two "high utility" learning techniques (Dunlosky 2013; Cepeda 2006). | No plan, schedule, reminder, weekly summary or calendar. `daily_goal` is picked by the child in onboarding, never shown to the parent and can't be edited later. | ✅ Plan (days + time), weekly days strip, .ics + Google Calendar, one daily time = the limit. Open: plan step in onboarding (F2) |
| P5 | **Sessions have no shape.** | Peak-end rule: a session is remembered by its best moment and its end. The ICO code asks that continuing be a choice. | After a story, "Next" loops into another story. The only ending is the parent's time limit. | ✅ Today path (warm-up → story → game) and a Done screen; "Read more" instead of a daily cap |
| P6 | **Adult content on child screens.** | Distraction and confusion; children ignore or mis-tap adult text. | Letter game shows tier names, "Skip", "(for the child to play alone)", "Starting at level…". The story shows "Show how this story was made". The 40px "For grown-ups" and "Sounds on" pills sit on the child's picker. | ✅ Letter-game adult text moved to a grown-up step; switching behind the gate; grown-up links quiet |
| P7 | **Understanding is never checked.** | Reading means understanding, and the Nepal benchmark includes 80% comprehension. | Decoding is scored per word. No comprehension question. Planned fix: §8.5. | ✅ mostly: spoken questions after each story, look-back on a miss, stories grow only when understood, parent count. Open: G5, G7, Q5 |
---

## 4. Who uses Athena, and what each person does

The **child** is the main character. The parent sets things up and then steps back. The teacher looks across children.

### Child (4–10, phone or tablet, often alone)

Design for three age bands, not one "child" (NN/g; Apple and the ICO code use similar bands):

| Band | Can do | Design for it |
|---|---|---|
| 4–5 | Can't read instructions; tap only; misses subtle feedback | Everything spoken; pictures first; ≤3 choices; no scrolling; 76px targets |
| 6–8 | Reads short words; likes games and collecting; tap/swipe | Spoken + short text; visible path and progress; 76px core targets |
| 9–10 | Reads instructions; wants autonomy and harder challenges | Text can lead; let them choose more; show the level number and map |

| Priority | Action |
|---|---|
| **Primary** | **Today**: one big button that runs warm-up → story → one game, then ends |
| Secondary | Free play (maths, clap the word, teach the cat), my Letter Map, hear again, back |
| Never | Scores, accuracy, stats, settings, links out |

### Parent (sponsor, busy, may not read English or Nepali well)

| Priority | Action |
|---|---|
| **Primary** | Set the plan once (days, time, goal). Each week, read the growth card and do **one thing**: ask the child one question about today's story |
| Secondary | Struggles, home ideas, controls (time limit, content), story review |

### Teacher

| Priority | Action |
|---|---|
| **Primary** | See which letters each child knows (mastery grid, skill graph) |
| Later | Class heatmap of learners × letters, reading groups, printable pack |

---

## 5. Answers to the questions we started with

**Are we making sure the problem is solved for the child?**
Partly. Each story is right for the child that day, and mastery is earned on evidence. But we don't show growth over time, we don't compare with a benchmark, and we don't check understanding. Problems P1 and P7, and backlog §9 F and G (§8.5), close that gap.

**How effective are the levels?**
As an engine metric they work: monotonic and earned. As something a 4–6-year-old understands, they don't. "Level 4" says nothing about which letters, and there is no picture of the road ahead. Keep the number for parents and older children. Give the child a **Letter Map**: their chosen animal walks a path of islands, one island per letter group (the same rows as the classroom wall chart in `MasteryGrid`). Mastered letters are filled, practising half-filled, next dashed. That shows visually what a level contains.

**Should we generate a personalised goal? Does that need more tests in onboarding?**
Yes to the goal, no to more tests. Onboarding already has 13 screens, and more would cost completion. The letter game already gives the starting point. Derive the goal from that result plus age and the planned days (for example "All vowel signs by mid-January", "Read a 40-word story by March"), and let the parent confirm or edit it on one screen. Re-check every ~2 weeks with a 1-minute "check-in" round inside the letter game. That also gives us the post-test we lack today (P1).

**How do we keep families and children coming back?**
- **For the parent:** a plan (days per week plus an anchor such as "after dinner"), a calendar file they can add to their phone (.ics), and later an optional weekly summary. This follows the Fogg Behavior Model, B = Motivation × Ability × Prompt: the *parent* gets the prompt, because the child doesn't own the device schedule.
- **For the child:** a session that is short, has a clear end, and finishes on a success (Today → DoneForToday), plus a reason to come back tomorrow: a preview of the next story ("Tomorrow: a story about your goat!", the Zeigarnik effect).
- **No streaks that reset.** Loss-framed streaks are a "reward loop" under the UK ICO Age Appropriate Design Code (Standard 5). Broken streaks make people quit (Silverman & Barasch 2023). 80% of popular apps for 3–5-year-olds already use manipulative designs like this (Radesky et al. 2022). We show **"4 reading days this week"**: it counts up, starts fresh each week, and never says "lost".

**Should we give a scheduling option or a personalised plan?**
Yes, for the parent. Make it part of the last onboarding step (a grown-up step), editable later in the parent view. Move the child's daily-minutes goal there too: it belongs to the parent, not to a 5-year-old.

**Does the child need to see the dashboard?**
No, not the stats. The parent dashboard stays behind the "For grown-ups" gate. The child gets their own, different view of progress: the Letter Map and a wall of "letters I can read", each tappable to hear "क, कागको क". It is a record of what they can do, not a reward shop. Stickers and trophies for playing more are a known lure (Radesky 2022), and rewards that children expect reduce how much they want to read for its own sake (Deci, Koestner & Ryan 1999).

**Levels, dashboards and plans aren't shown up front. Should they be?**
For the child, the home screen shows Today first, then a thin strip of the Letter Map. For the parent, the parent view opens with the plan and the growth card; details come after.

---

## 6. Audit findings

Severity: **H** blocks the goal for the child; **M** hurts usability or trust; **L** polish or consistency.
Principle sources are listed in §11.

### 6.1 Child surface

| # | Finding | Principle | Sev | Fix | Where | Status |
|---|---|---|---|---|---|---|
| C1 | Onboarding questions are shown in the buddy's bubble but never spoken | Speak every instruction (Google; NN/g; ICO 0–5) | H | Auto-speak each question in the child's language; replay button on the bubble | `frontend/src/screens/AddLearner.tsx:202-210` | ✅ |
| C2 | Home tiles, "Who's reading today?" and "Which story today?" are text only | Same | H | Speaker icon on each tile; speak the screen title once on arrival | `ChildHome.tsx`, `LearnerPick.tsx`, `StoryChoice.tsx` | ✅ |
| C3 | No single obvious next step on the child home: 4–8 tiles of equal weight | Hick's law; one primary per view (DESIGN §9) | H | One large "Today" button with a 3-dot path; free-play tiles below | `ChildHome.tsx:81-125` | ✅ Today path, then the quest home |
| C4 | No end to a session; "Next" loops into the next story | Peak-end rule; ICO Std 5 (no autoplay, stopping is easy) | H | DoneForToday card after the Today path: what you read, buddy goodbye, tomorrow's preview | `StoryScreen.tsx:332-378` | ✅ Done screen |
| C5 | Level is a number; what a level contains is never shown | NN/g cognition (abstract goals under 6); goal-gradient | H | Letter Map on the child home; level number only for 9+ and adults | `StageBadge.tsx`, `athena/stages.py` | ✅ Quest home (UX-E2) |
| C6 | Letter game shows adult text: tier name, "Skip", "(for the child to play alone)", "Starting at level…" | Separate adult content (Apple; Google) | M | Move these into a grown-up step after the river is crossed | `DiagnosticScreen.tsx:138, 158, 182, 201-219` | ✅ |
| C7 | Touch targets below the child minimum | Fitts; NN/g: 2×2 cm for young children | M | Core child actions ≥76px; all child targets ≥64px | `WordToken.tsx:41`, `MathsScreen.tsx:216-221`, `ReteachPanel.tsx:115`, `EnglishGloss.tsx:23`, `ClapScreen.tsx:161`, `LetterPractice.tsx:58,68`, `TeachScreen.tsx:153`, `LearnerPick.tsx:42,47` | ✅ |
| C8 | "Read to me" loses its label on phones | Icon + word; never icon alone for key actions (Google) | M | Keep a short label or speak it on tap-and-hold | `StoryScreen.tsx:305` | ✅ |
| C9 | LevelUpCard never lists new letters (`learned={[]}`) | Informational feedback (SDT competence) | M | Pass the letters that went up | `StoryScreen.tsx:344` | ✅ |
| C10 | "New star!" banner always draws 1 of 3 stars | Honest feedback (DESIGN §6.8) | M | Draw the real count | `ChildHome.tsx:74-77`, `learner.ts:26-41` | ✅ |
| C11 | Clap results use ⭐ emoji | DESIGN §8–9: no emoji | L | Use `LevelStars` or a lucide star | `ClapScreen.tsx:144` | ✅ |
| C12 | Child copy mixes UI language and story language ("You reached Level 2!" under Nepali praise) | One language per child screen (§7 voice rules) | M | Child-facing copy follows the story's language | `LevelUpCard.tsx`, `StageBadge.tsx` | ✅ |
| C13 | Time-limit screen is English only and not spoken | Speak every instruction; bilingual | M | Speak it; translate it; buddy waves goodbye | `StoryScreen.tsx:218-222`, `MathsScreen.tsx:96-100`, `TeachScreen.tsx:99-103` | ✅ |
| C14 | Maths cat ignores the child's chosen buddy | Relatedness (SDT); consistency | L | Use the chosen buddy | `MathsScreen.tsx:152` | ✅ |
| C15 | The letter game can't be replayed from the child home | Re-check for growth (P1) | M | 2-weekly check-in round inside the Today path | `DiagnosticScreen.tsx`, `athena/diagnostic.py` | Open: 2-weekly check-in (F8) |
| C16 | "Sounds on" mutes effects but nothing tells a child that sound is off | Google: kids may not know how to turn sound on | L | Visible "sound off" icon; spoken check on first open | `LearnerPick.tsx:42`, `sound.ts` | ✅ |
| C17 | No comprehension check | Hirsh-Pasek "minds-on"; Nepal benchmark includes comprehension | H | Spoken questions after each story, answered by tapping pictures; code checks every question (§8.5) | new; `athena/progression.py`, `athena/agents/picture.py` | ✅ Questions (UX-G) |
| C18 | Every open starts at "Who's reading today?", and any child can tap any profile. Siblings reading on each other's profile corrupt mastery, so the next story and the parent view are wrong | Personalisation depends on clean per-child data; one primary action (Hick); adult controls behind a gate (Apple; Google) | H | Open on the last child's home; spoken greeting by name; switching child behind the grown-up gate; picker only for shared devices | `Landing.tsx:113-125`, `App.tsx`, `LearnerPick.tsx`, `ChildHome.tsx`, `ParentGate.tsx` | ✅ UX-B |
| C19 | Many child taps are silent: home tiles, Back, Next, "Read to me", help-card buttons, word taps in Teach, onboarding Next/Back. Only about 13 places play `sfx.pop` | Children expect sound and response to every tap (NN/g); immediate feedback (Doherty threshold); a pre-reader can't tell from text whether a tap worked | M | One shared tap sound on every child control (§8.6) | `frontend/src/sound.ts`, all child screens | ✅ useTapSounds |
### 6.2 Parent and teacher surface

| # | Finding | Principle | Sev | Fix | Where | Status |
|---|---|---|---|---|---|---|
| A1 | No start → now growth, no level history, no benchmark | Proof of learning (P1) | H | GrowthCard: letters and WCPM since the letter game; level-history line; WCPM vs benchmark band labelled "a guide" | `ParentScreen.tsx`, `athena/dashboard.py`, `athena/stages.py` (store per-session snapshots) | ✅ |
| A2 | No plan, schedule or reminder | Fogg B=MAP (prompt the parent) | H | Plan step (days, time anchor, goal); "4 of 5 planned days this week"; .ics export | `AddLearner.tsx`, `athena/profile.py`, `ParentScreen.tsx` | ✅ |
| A3 | Daily goal set by the child, not shown to the parent, not editable | Right owner for the decision | M | Move to the parent plan step; editable in the parent view | `AddLearner.tsx:108-122`, `athena/profile.py:21` | ✅ |
| A4 | Parent view is long (12 sections) with no clear first action | Hick; serial position (first and last are remembered) | M | Order: plan + growth → "one thing to do" → this week → struggles → the rest folded | `ParentScreen.tsx` | ✅ |
| A5 | No prompt for parent–child talk about the story | Cooney Center 2017: linking the story to the child's life improves comprehension; Hirsh-Pasek "socially interactive" | M | "Ask Sita: what did the goat eat?" generated from the story, shown first | `ParentScreen.tsx`, `athena/agents/coach.py` | ✅ |
| A6 | ParentGate copy, "Used today" and the teacher view are mostly English | Bilingual parents; DESIGN §1 Devanagari first-class | M | Route through `bi()` | `ParentGate.tsx`, `MasteryScreen.tsx`, `ui.ts` | ✅ |
| A7 | "For grown-ups" is a pill on the child's picker | NN/g: a text-only footer link works well for parent areas | L | Move behind the child's avatar button and the gate (§8.1, C18) | `LearnerPick.tsx:47` | ✅ |
| A8 | Adult pages break DESIGN radius rules (`rounded-xl`, `rounded-2xl`, `border-b-4` cards) | DESIGN §4, §9 | L | Use `radius-md` on adult pages | `ParentScreen.tsx`, `ParentGate.tsx:55` | ✅ |
| A9 | Teacher view covers one child; DESIGN §7 asks for a class heatmap | Teacher primary action | M (roadmap) | Learners × letters heatmap | `MasteryScreen.tsx` | Later (roadmap) |
### 6.3 What already works (keep it)

- Never says "wrong", never plays a wrong sound, never shows a score to the child.
- State is never shown by colour alone (word underline shapes; mastery fills).
- Story choice offers 3 pictures, a good number for young children (Hick, Miller).
- The wait screen turns a 4–8 s wait into a warm-up (Doherty threshold).
- Reading words light up live (0.1–0.3 s), and help opens on confusion.
- No audio is kept, which matters: a child's voice is personal data under COPPA (2025 amendments add voiceprints).
- The reading screen is free of hotspots and mini-games. Takacs et al. (2015) found extras on a story page cancel the comprehension benefit. Keep games outside the story.

---

## 7. Voice and tone

**The buddy talks to the child** like a warm older sibling who reads with them.
- Short: one idea per line, 8 words or fewer. Present tense. Use the child's name often.
- Nepali: तिमी forms (पढ, पढ्यौ, सँगै पढौँ). English: plain words a 5-year-old knows.
- **Spoken first.** Every child instruction has audio; the picture comes second and text third.
- **One language per child screen**: the story's language. No "You reached Level 2!" under Nepali praise.
- **Praise what the child did, specifically**: "You read खसी all by yourself!", "You fixed that word!". Not "Amazing! 100 points!". Praise effort and strategy, never cleverness.
- **Mistakes are a next step, not a verdict**: "Let's look together." "Listen, then try." A model reading follows.
- **Endings are warm and final**: "Great reading today, Sita. See you tomorrow!"

**Never say to a child:** wrong, fail, lose, lost, hurry, quick, "don't stop", "come back or…", "you missed", scores or percentages, comparisons with other children. No pressure from characters ("Don't just stand there!"). No countdowns.

**Athena talks to the parent** like a calm, honest coach.
- Nepali: तपाईं / -नुहोस् forms. The child is still referred to with plain forms, never उहाँ.
- Facts first, then **one** thing to do: "Sita read on 4 days. Ask her what the goat ate."
- About difficulty: "is finding ड hard", never "is weak at", "is behind" or "failed".
- Honest about the machine: say what was measured and what is a guess. Benchmarks are "a guide".
- `bi()` on every adult string, Nepali first. No English placeholders in Nepali slots.

**Consistency language.** Count up, never down: "4 reading days this week". Never "streak", "lost", "broken" or "don't lose your…". The count starts fresh each week.

| Moment | English | नेपाली |
|---|---|---|
| Today button | Today's reading! | आजको पढाइ! |
| Story choice | Which story today? | आज कुन कथा पढ्ने? |
| Warm-up | Tap a letter to hear it. | अक्षर छोएर सुन। |
| Stuck on a word | Let's look together. | सँगै हेरौँ। |
| Great reading | You read it all by yourself! | तिमी आफैँले पढ्यौ! |
| Good try | Good try! Let's read it together. | राम्रो प्रयास! सँगै पढौँ। |
| New letter | Now you can read ख! | अब तिमी ख पढ्न सक्छौ! |
| Done for today | Great reading today. See you tomorrow! | आज राम्रो पढ्यौ। भोलि भेटौँ! |
| Time limit | That's all for today. Let's read again tomorrow! | आजलाई यति नै! भोलि फेरि पढौँ। |
| Parent: week | Sita read on 4 days this week. | सीताले यो हप्ता ४ दिन पढी। |
| Parent: one thing | Ask Sita: what did the goat eat? | सीतालाई सोध्नुहोस्: खसीले के खायो? |

The Nepali strings above are drafts. Each one goes to the native-speaker reviewer and is logged in `eval/human_review.md` before use.

---

## 8. Child journey and proposed experience

Rules for the journey:
- **One primary action per child screen.** On the child home it is Today.
- **A clear start, a short middle, a calm end.** No autoplay into another story; continuing is the child's choice. Every session ends on a success (DoneForToday) or the calm time-limit screen.
- **Progress the child sees** is the Letter Map and a wall of letters they can read. It is a record of what they can do, not a reward shop: no stickers, coins or trophies for playing more.
- **Touch targets:** 76px for core child actions (Today, mic, Next, Back, home tiles, answer tiles, help-card buttons), 64px minimum for everything else including story words. No small close buttons.
- **The child never sees** scores, accuracy, stats, settings, links out or adult explanations.

### 8.1 Opening the app and switching child

Pattern from Duolingo ABC: the app reopens where the child left off, and only a grown-up can change the child.
For Athena this matters more: every story depends on that child's letter record. If Ram reads on Sita's
profile, Sita's mastery, her next story and her parent view all go wrong. Siblings sharing one tablet is the
normal case in our families.

```
Open app
  ├─ signed-in family, last child known → that child's home
  │     (or back into today's unfinished story, same day only)
  │     Buddy says: "Hi Sita! Ready to read?"  + her avatar
  │     → a child who can't read knows from the voice and picture whether it's their profile
  ├─ one child in the family             → that child's home; the picker is never shown
  ├─ shared-device setting on (classroom) → "Who's reading today?" every time
  └─ new device / no family              → landing → onboarding
Child home, top-left: the child's avatar (76px)
  → grown-up gate → picker · add a learner · For grown-ups · Sounds · shared-device setting
```

Rules:
- Nothing on the child's screens leads to another child's profile, settings or the parent views without the gate.
- The last child is remembered on the device (localStorage) and on the server, so a cleared browser still opens correctly.
- "For grown-ups" leaves the child's screens and lives behind the avatar button (replaces A7).
- **Shared device** ("Ask who's reading each time") is a grown-up setting for classrooms, where a teacher can't unlock the gate between every child.
- The child's home is a quest path like Duolingo's: the child's picture on the current stop, stops ahead **locked** (user decision 2026-11-23, as in Duolingo ABC: children read a lock as "not yet"), and it starts from where the letter game placed them (§9 UX-E2).

### 8.2 Child: one session

```
Open app → last child's home, spoken greeting (§8.1)
        │
Child home ─ [ TODAY ●──○──○ ]  ← one big button, spoken
        │       Letter Map strip   ← tap to open the map
        │       Free play: Maths · Clap · Teach
        ▼
1 Warm-up (1 min)  letters being practised, tap to hear "क, कागको क"
2 Story (5–7 min)  pick 1 of 3 → read aloud → help card if stuck
  Questions (<1 min) 1–3 spoken questions, tap a picture (§8.5)
3 One game (2 min) clap / teach the buddy / maths, chosen by code from today's needs
        ▼
DoneForToday
  "You read 23 words today!"  + new letters on the map
  Buddy: "See you tomorrow, Sita!"
  Tomorrow: a story about your goat  (picture)
  [ Home ]   (no autoplay; free play still allowed)
```

Every 2 weeks, step 1 becomes a 1-minute check-in round of the letter game. It feeds the growth card.

### 8.3 Parent: one week

```
Set up once:  days per week · time anchor ("after dinner") · goal (auto-written, editable) · daily minutes
              → "Add to calendar" (.ics)
Every week:   Growth card  (start → now: letters, words/min, level line, benchmark band)
              This week    "4 of 5 planned days"  (never "streak lost")
              One thing    "Ask Sita: what did the goat eat?"
              Then: struggles · home ideas · stories · controls
```

### 8.4 New components (add to DESIGN.md §6 and `/styleguide` before screens)

| Component | Purpose | Builds on |
|---|---|---|
| `TodayPath` | Big child button with a 3-step dot path; the current step is spoken | `StageBadge` style, lucide icons |
| `DoneForToday` | Calm session ending: words read, new letters, goodbye, tomorrow's preview | `LevelUpCard`, `UnitChip` |
| `LetterMap` | Islands of letter groups; the child's animal on the current one | `MasteryGrid` rows, `UnitChip` shapes, `SkillGraph` data, `RiverCrossing` animal |
| `SpeakButton` | Speaker icon that plays a fixed phrase; used on every child instruction | `sound.ts`, fixed phrases in `athena/api.py:961-973` |
| `GrowthCard` | Parent: start → now, level line, benchmark band | DESIGN §2 dataviz (max 2 series) |
| `WeekDays` | "4 of 5 planned days": 7 day-shapes, filled or outlined, plus a word | Shape rule §2 (not colour alone) |
| `ChildSwitcher` | The child's avatar, top-left; opens the grown-up gate, then picker and grown-up menu | `ParentGate`, `LearnerPick` avatar tiles |
| `QuestionCard` | Spoken question with 3 picture tiles (or 2–3 cards to put in order); look-back highlight on a miss | `StoryChoice` tiles, `/api/pictures`, `WordToken` highlight |
| `useTap` / child `Button` | One wrapper for every child control: tap sound on press, press-down visual, throttle | `sfx` in `sound.ts`, existing press-down style |
| `AskYourChild` | One conversation question about today's story | `coach.py` |

### 8.5 Checking understanding (P7)

**The idea.** After the child reads, the buddy asks 1–3 questions **out loud**, for example "What did the goat eat?". The child answers by **tapping one of 3 pictures** (grass, rice, apple), so a child who can't read yet can still answer. Questions come on their own screen after the story, never on the story page, because extras on the reading page hurt understanding (Takacs 2015).

| Age | Questions | Kind |
|---|---|---|
| 4–5 | 1 | Who or what: "Who ran to the river?" |
| 6–8 | 2 | Who or what, plus order: put 2–3 picture cards in story order |
| 9–10 | 3 | Adds why or how it felt: tap a face (happy, sad, scared) |

**Model proposes, code decides.**
1. The writer drafts the question, the right answer and 2 wrong options in the same call that writes the story (structured output; about no extra cost).
2. Code checks each question:
   - the right answer is a word in the story;
   - the wrong options are not in the story;
   - all 3 have a picture in the shared word-picture bank (`concrete_noun()`, `/api/pictures/{lang}/{noun}`, [athena/agents/picture.py](../athena/agents/picture.py)).
3. Answerability check: Flash-Lite gets the story and the question without the answer and must pick the same one. If not, the question is dropped (< $0.0001).
4. Fallback: code builds a "who" question from the story's main character, which is always known.

**A miss is never "wrong".** The buddy says "Let's look back," and the sentence that holds the answer lights up. The child tries again. Looking back in the text is a comprehension skill in itself. Only the first tap is recorded.

**Finding out why a child doesn't understand.** The Simple View of Reading (Gough & Tunmer 1986) says reading comprehension depends on decoding *and* understanding spoken language together. If a child read with low accuracy, Athena reads the story aloud first and then asks, which separates the two:

| Decoding (scored today) | Questions | Meaning | What Athena does |
|---|---|---|---|
| Good | Good | Reading for meaning | Bigger stories |
| Good | Poor | Reads the words without taking in the meaning | Hold story size; more "Read to me" and talk prompts |
| Poor | Good when read aloud | Understands; decoding is the block | Keep practising letters (today's loop) |
| Poor | Poor even when read aloud | Language or vocabulary gap | Simpler words and themes; tell the parent |

**How it plugs in.**
- **Story size** goes up only with ≥90% reading accuracy **and** at least 2 of the last 3 questions right on the first try (`athena/progression.py`). No moving up just by sounding out words.
- **Letter mastery** stays based on decoding only.
- **Parent view:** "Understood: 8 of 10 questions this week", against the national 80% benchmark. The `AskYourChild` prompt carries the same habit into talk at home.
- **Today path:** story → questions → game. Adds under a minute.
- **Eval:** share of questions that pass the answerability check, validity of the wrong options, native-speaker review of Nepali questions.
- **Later:** a spoken retell ("Tell the cat what happened"), which is harder to score.

### 8.6 Sound on every tap

A pre-reader can't read "Saved" or "Loading", so sound is how they know a tap worked. Children expect every tap to respond (NN/g).

Rules:
- **Every child control makes a sound on press**: tiles, buttons, Back, Next, answer tiles, word taps, letter chips, avatar. One shared wrapper (`useTap` / child `Button`), so no screen can forget it.
- **Play on press, not on release**, within 50 ms, together with the existing press-down visual. Feedback must feel instant (Doherty threshold).
- **A small family of sounds, not one per button** (all in `sound.ts`, synthesised):
  - `pop`: select or tap (tiles, answers, letters, words)
  - `tock`, new: a softer, lower tap for going back or forward (Back, Next, Home)
  - existing `chime`, `sparkle` and `tada` stay for results and celebrations
- **A wrong answer sounds exactly like a right tap.** The result sound (chime) comes only for success; a miss stays silent. There is never a "wrong" sound.
- **Spoken audio wins.** If a tap also speaks (a `SpeakButton`, a word), the pop plays first and the voice follows; effects never play over speech.
- **Silent while the microphone records** (the effect would be recorded) and when sound is muted.
- **No machine-gun.** Repeated taps on the same control within 80 ms make one sound; disabled controls make none.
- **Haptics**: a 10 ms vibration where the browser supports it (Android), as a second channel. iOS Safari ignores it, which is fine.
- **Tapping the buddy** on the child home gives a short reaction (a sound and a wiggle), because children expect characters to respond. Not on the story picture: the story page stays free of hotspots.
- Adult pages stay silent.

---

## 9. Backlog and status

Order reflects impact on the goal. Built on branch `ux-audit-build` (TODO.md UX-A…UX-G, PILOT-1).
Status 2026-11-27: **A, B, C, D, E all built** except the items marked *open* below; F and G mostly built.

| Open item | What | Who |
|---|---|---|
| D2 | Pick the game from today's needs (struggling letter → clap or teach) | build |
| D (new) | Tap the buddy on home: sound + wiggle | build |
| F1 | Plan step at the end of onboarding (the plan is editable in the parent view already) | build |
| F5 | 2-weekly letter-game check-in (C15) | build |
| G5 | Question eval: answerability, wrong-option validity | build |
| E (new) | Understanding stops on the quest path | build |
| C | Native review of the newest Nepali phrases | native speaker |
| H | Roadmap: spoken retell, parent email/push, class heatmap, print pack | after the finale |

Re-checked 2026-11-27 after the redesigns: every child screen speaks on arrival at 360px and 768px,
and no child control is under 64px (maths answers and Teach words were fixed to get there).

Changed from the plan while building: the Letter Map (E) became a **quest home** with locked stops
ahead (user feedback); questions use **words**, with a picture only when the child can't read a word
yet (pictures cost an image each); there's **no daily cap**, only the parent's time limit; growth is
**read back from each reading's letter changes** instead of stored snapshots.

### A. Quick fixes (rules already in DESIGN.md)
1. Touch targets: core child actions ≥76px, all child targets ≥64px (C7, C8).
2. Pass real `learned` to LevelUpCard (C9); real star count (C10); lucide stars in clap (C11).
3. Child copy follows story language (C12); translate the time-limit screen, ParentGate, "Sounds on", "For grown-ups" (C13, A6).
4. Move adult text out of the letter game into a grown-up step (C6).
5. Use the chosen buddy in maths (C14).
6. Tap sound on every child control: `useTap` wrapper, `tock` sound, throttle, haptics (C19, §8.6).
7. Adult radius cleanup (A8). ("For grown-ups" moves behind the avatar button in B.)

### B. Open on the last child; switching behind the gate (C18)
1. Remember the last child per device and per family; `/` and `/app` open that child's home (`Landing.tsx:113-125`, `App.tsx`).
2. Resume today's unfinished story if there is one (same day; no new generation).
3. Spoken greeting by name on open, using the fixed-phrase audio.
4. `ChildSwitcher` avatar button → grown-up gate → picker and grown-up menu; remove "For grown-ups" and "Sounds on" from child screens (`LearnerPick.tsx`, `ChildHome.tsx`).
5. One-child families skip the picker; "Shared device" setting brings it back for classrooms.

### C. Spoken guidance for pre-readers (P3)
1. `SpeakButton` component; fixed phrases for every child instruction in both languages, generated once and cached like the existing praise (`athena/api.py:961-973`).
2. Auto-speak: onboarding questions, screen titles, LevelUpCard, DoneForToday, the time-limit screen, Teach and Maths bubbles (C1, C2, C13).
3. Visible "sound off" state (C16).

### D. Today path and DoneForToday (P4, P5)
1. `TodayPath` on the child home as the single primary action (C3).
2. Code picks the game for step 3 from today's needs (struggling letter → clap or teach; maths due → maths).
3. `DoneForToday` with tomorrow's preview; no autoplay (C4).

### E. Letter Map and letters wall (P2)
1. `LetterMap` built from `progression.SEQUENCE` + `athena/skills.py` + mastery (C5).
2. Strip on the child home; full map one tap away; level number shown to 9+.

### F. Parent plan, growth and weekly days (P1, P4)
1. Plan step at the end of onboarding: days, time anchor, goal, minutes. Move `daily_goal` (A2, A3).
2. Store a per-session progress snapshot (level, letters mastered, WCPM) so history exists (A1).
3. `GrowthCard`, `WeekDays`, `AskYourChild` at the top of the parent view; reorder the rest (A4, A5).
4. .ics calendar export.
5. 2-weekly check-in round (C15).

### G. Checking understanding (P7, C17)
1. Writer returns questions with each story; code checks (answer in story, wrong options not in story, all have pictures); Flash-Lite answerability check; "who" fallback.
2. `QuestionCard` on `/styleguide`, then in the Today path after the story; look-back highlight on a miss.
3. Read-aloud-then-ask when decoding was poor; store first-try results per session.
4. Story size needs comprehension as well as accuracy (`athena/progression.py`); parent view shows "understood x of y".
5. Eval: answerability rate, wrong-option validity, native review.

### H. Roadmap
1. Spoken retell ("Tell the cat what happened").
2. Optional weekly email or web push to the parent (never to the child).
3. Class heatmap for teachers (A9); printable pack.
4. Pilot with 3–5 children, tested per age band (4–5 and 9–10 alone, 6–8 in pairs, per NN/g).

### How we'll check each phase
- Walk the whole child flow at 360px and 768px with sound on **without reading any text**. Every step must still be doable.
- Measure every child target in devtools (≥76px core, ≥64px all).
- New Nepali copy reviewed by a native speaker and logged in `eval/human_review.md`.
- Backend: tests for progress snapshots, goal derivation and the weekly-days count.

---

## 10. Design principles (from the research)

1. Design for age bands 4–5, 6–8, 9–10, not "children". *(NN/g; Apple; ICO)*
2. Core child targets about 2×2 cm (76px); never a small close button. *(NN/g physical; Fitts)*
3. Tap first; every drag has a tap alternative; no pinch, double-tap or two-handed gestures. *(NN/g; Google)*
4. Every instruction is audio + picture, with text as the third channel. *(Google; NN/g; ICO 0–5)*
5. Show, don't explain: animated demos over words; real objects over digits for young children. *(NN/g cognition)*
6. One navigation model; home/back always visible; no scrolling for under-6s. *(NN/g; Google; Jakob)*
7. Few choices and one recommended next step. *(Hick; Miller)*
8. Keep the story page clean: narration and pictures help, extras hurt. *(Takacs et al. 2015)*
9. One clear learning goal per session; minds-on, not just tapping. *(Hirsh-Pasek et al. 2015)*
10. Stories about the child's own world. *(Hirsh-Pasek "meaningful")*
11. Prioritise letter–sound and decoding, plus connected text every day. *(IES/WWC Practice Guide 21)*
12. Bring misread words back at widening intervals as quick practice. *(Dunlosky 2013; Cepeda 2006)*
13. Short daily sessions (~10 min) beat long ones. *(Dunlosky; Khan Academy Kids trial ~13 min/day)*
14. Judge fluency against local benchmarks and show growth, not rank. *(Nepal EGRA: 45 WCPM + 80% comprehension; Hasbrouck & Tindal 2017)*
15. Respond within 400 ms or show that we're listening. *(Doherty threshold)*
16. Mistakes get a gentle highlight and a model reading, never a red X or lost progress. *(Google; peak-end)*
17. End every session on a success. *(Peak-end rule)*
18. Show progress within the session, never artificial progress to keep a child playing. *(Goal-gradient; Zeigarnik; ICO Std 5)*
19. No loss-framed streaks, daily-reward lures, countdowns or nagging characters. *(Radesky 2022; ICO Std 5; Silverman & Barasch 2023)*
20. Praise what the child did, specifically; don't promise rewards for playing. *(Deci, Koestner & Ryan 1999; Self-Determination Theory)*
21. Stopping is easy; continuing is the child's choice; no autoplay. *(ICO Std 5, 13)*
22. Adult content behind a gate; a quiet text link for parents. *(Apple 1.3; Google; NN/g)*
23. Parent view: short, actionable, with one question to ask the child. *(Cooney Center 2017; Takeuchi & Stevens 2011)*
24. Prompt the parent, not the child, at a moment tied to an existing routine. *(Fogg Behavior Model)*
25. Minimise data: voice used only to score and never kept; no third-party ads or analytics. *(COPPA FAQ F.6; 2025 COPPA rule; Apple 5.1.4; Google Play Families)*
26. Test with real children per age band; attractive design hides problems. *(NN/g; aesthetic-usability effect)*

---

## 11. Sources

Children's UX
- NN/g, Children's UX: Usability Issues in Designing for Young People. https://www.nngroup.com/articles/childrens-websites-usability-issues/
- NN/g, Design for Kids Based on Their Stage of Physical Development. https://www.nngroup.com/articles/children-ux-physical-development/
- NN/g, Designing for Kids: Cognitive Considerations. https://www.nngroup.com/articles/kids-cognition/
- Google, Designing engaging apps (Building for Kids). https://developers.google.com/building-for-kids/designing-engaging-apps
- Laws of UX: Fitts, Hick, Jakob, Miller, Goal-Gradient, Zeigarnik, Peak-End, Serial Position, Doherty, Aesthetic-Usability. https://lawsofux.com/

Platform, law and ethics
- Apple, Design safe and age-appropriate experiences. https://developer.apple.com/kids/
- Apple, App Review Guidelines 1.3 and 5.1.4. https://developer.apple.com/app-store/review/guidelines/
- Google Play Families policies. https://support.google.com/googleplay/android-developer/answer/9893335
- FTC, Complying with COPPA: FAQ. https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions
- Fenwick, COPPA's coming of age (2025 amendments). https://www.fenwick.com/insights/publications/coppas-coming-of-age-key-compliance-changes-in-ftcs-final-rule
- UK ICO, Age Appropriate Design Code, Standard 5 (detrimental use of data) and Standard 13 (nudge techniques). https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/
- Radesky et al. (2022), Prevalence and Characteristics of Manipulative Design in Mobile Applications Used by Children, JAMA Network Open. https://pmc.ncbi.nlm.nih.gov/articles/PMC9206186/

Learning science
- Hirsh-Pasek et al. (2015), Putting Education in "Educational" Apps. https://www.psychologicalscience.org/publications/educational-apps.html
- Takacs, Swart & Bus (2015), Benefits and Pitfalls of Multimedia and Interactive Features in Technology-Enhanced Storybooks. https://pmc.ncbi.nlm.nih.gov/articles/PMC4647204
- Joan Ganz Cooney Center (2017), Judging a Book by More than Its Cover. https://joanganzcooneycenter.org/2017/07/26/judging-a-book-by-more-than-its-cover-exploring-features-of-traditional-and-e-book-reading-experiences-that-support-childrens-learning/
- Takeuchi & Stevens (2011), The New Coviewing. https://joanganzcooneycenter.org/wp-content/uploads/2014/03/JGC_CoViewing_iPadPrint.pdf
- Deci, Koestner & Ryan (1999), meta-analysis of extrinsic rewards. https://pubmed.ncbi.nlm.nih.gov/10589297/
- Dunlosky et al. (2013), Effective Learning Techniques. https://www.psychologicalscience.org/news/releases/which-study-strategies-make-the-grade.html
- Cepeda et al. (2006), Distributed Practice in Verbal Recall Tasks. https://pubmed.ncbi.nlm.nih.gov/16719566/
- IES/WWC, Foundational Skills to Support Reading for Understanding in K–3. https://ies.ed.gov/ncee/wwc/PracticeGuide/21
- Hasbrouck & Tindal (2017), Oral Reading Fluency Norms. https://www.kirtlandschools.org/Downloads/2017%20Oral%20Reading%20Fluency%20Norms.pdf
- Gough & Tunmer (1986), Decoding, Reading, and Reading Disability (the Simple View of Reading), *Remedial and Special Education* 7(1). Classic reference; not re-checked online for this audit.
- RTI, Nepal Early Grade Reading Assessment. https://shared.rti.org/node/275

Habit and comparable apps
- Fogg Behavior Model. https://behaviormodel.org/
- Duolingo, The habit-building research behind your streak (adult design; counter-example for children). https://blog.duolingo.com/how-duolingo-streak-builds-habit
- Silverman & Barasch (2023), On or Off Track: How (Broken) Streaks Affect Consumer Decisions. https://udel.edu/udaily/2024/march/power-of-streaks-motivation-jackie-silverman
- Google, Read Along (vendor data: 100 minutes, fluency gains). https://blog.google/outreach-initiatives/education/celebrate-international-literacy-day-read-along/

Notes on the evidence: the ICO pages and the Nepal EGRA reports were read through search summaries, not the full text. Check the exact wording before quoting them. Read Along and Khan Academy Kids figures are vendor or small-sample results. The Hasbrouck & Tindal norms are for US English and must not be applied to Nepali.
