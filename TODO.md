# Athena — TODO

Live tracker. PLAN.md is the plan; this is the state. Update on every commit.

## Done
- [x] H1 Nepali decomposer + verifier (C/M/K signatures), tests
- [x] H2 Nepali seed list (310 words), config, model smoke test
- [x] H2 GCP project `<project>`, billing, APIs, gcloud + ADC
- [x] H2 STT bake-off: `chirp_3` @ `us` + phrase hints chosen (scripts/stt_probe.py)
- [x] H3 English verifier + lexicon (1,334 words, 71 tricky), tests
- [x] H4 Generation loop: planner → writer → verifier, cumulative feedback, verified fallbacks, JSONL log

- [x] H5 Illustrator (Gemini image, 4:3), parallel with writer, DESIGN.md §8 style
- [x] H5 Media store (local dir dev / GCS prod), proxied via `/api/media/{id}`
- [x] H5 In-memory learner/story store, 2 seeded learners (sita, ram)
- [x] H5 FastAPI: learners, `POST /api/session/start`, `GET /api/stories/{id}`, SPA static
- [x] H5 Rate limit on story generation (6/min/IP, 40/min global)
- [x] H5 Frontend: Vite + React + TS + Tailwind v4, DESIGN.md tokens, WordToken / StoryCard / VerifierLog, learner pick + story screens

## Local dev
- API: `.venv/bin/uvicorn athena.api:app --port 8077` (port 8000 is taken on this machine)
- Frontend: `cd frontend && npm run dev` → http://localhost:3000 (proxies /api → 8077)
- Types: `npx openapi-typescript http://localhost:8077/openapi.json -o src/api-types.ts`

## Deferred — deploy (user will trigger)
- [x] Dockerfile (multi-stage: node build → python, ffmpeg, non-root), container e2e 11/11
- [x] scripts/deploy.sh: Secret Manager key, private GCS bucket, service account roles, Firestore env (not run yet)
- [ ] Run deploy.sh (MIN_INSTANCES=1 on demo days, 0 otherwise)
- [ ] **GATE: verified illustrated story on public URL**

## Submission (due 2026-10-18 23:00)
- [x] README for judges (live demo, 3-minute tour, guarantees, measured numbers, Google services, safety, developer guide)
- [ ] Screenshots
- [ ] Fill pptx deck from presentation/DECK_PLAN.md
- [ ] Public GitHub repo (user go-ahead; re-check no secrets / project ID)
- [ ] Video script + recording
- [ ] Ask: video length, team name, image quota increase

## Next
- [x] H6 Eval harness: verdict line, retries, cost. Full runs 100/100 SUCCESS, 0 shipped (eval/results/)
- [x] Theme-aware planner (ne fallback 38%→28%) + 20s app generation budget
- [x] H7 Alignment (audible-only Nepali scoring), STT chirp_3 + Gemini fallback, /api/session/read, record button + word colours
- [ ] H7 **You: try read-aloud in a browser with a real mic** (headless can't)
- [ ] Eval C: human recordings with scripted errors (TTS 'fixes' scripted errors; non-words need humans)
- [x] H9 Mastery loop: rule (3 correct sessions → mastered; 2 errors in a session → practising + sits out 1 story), `/api/session/close`, change strip, `#/mastery/<learner>` grid
- [ ] Demo note: demotion needs the SAME unit wrong twice in one reading (e.g. misread two ब words)
- [ ] H10 Thin ADK wrap; Gemma safety pre-screen; cost/latency instrumentation
- [ ] H11 Teacher view, print pack, GitHub Action (tests + eval)
- [ ] H12 Eval run, charts

- [x] Dynamic progression: unit introduction by unlock value (2.7x readable words at 40 units), 3 difficulty levels enforced like letters, honorific-aware seed
- [ ] Deck chart: eval/results/coverage_ne.csv + coverage_en.csv (unlock vs teaching order)
- [ ] Eval re-run with levels (eval uses default level 2) and template fallback

- [x] Personalisation: name case endings (सीताले), learner profiles (favourite animal/food, general setting) → personal themes ~60% of stories; add-learner screen #/new for the pilot

- [x] Placement diagnostic: 2-min tiered card check (adult taps read / not yet), places units + level; runs after add-learner
- [x] Re-teach: tap word → hear (Gemini TTS, cached, story words only), parts with error unit marked, practice retry (no STT hint)
- [x] Persist learners: state/learners.json, atomic, delete endpoint + button (Firestore still needed for Cloud Run)
- [x] Parent dashboard #/parent/<id>: week stats, learned units, struggle alerts (demoted 2× in 30 days), home activities (model + verified child words), recent stories
- [x] Encouragement: spoken praise from fixed phrases, 'new letters you can read' strip, gentle 'let's practise'
- [x] Time controls: parent daily limit, friendly 'see you tomorrow'
- [x] Re-teach picture cue for concrete nouns

- [x] History: every story + per-word reading per learner (state/stories/*.jsonl, no audio), parent story review #/parent/<id>/story/<sid>
- [ ] Pilot data export for eval D (per-word error profiles from state/stories)

- [x] Safety check before display (blocklist + Flash-Lite), unsafe -> verified template
- [x] ADK writer engine (agent must pass verifier tool; WRITER_ENGINE=adk), benchmarked vs loop
- [x] Live follow-along (STT v1 streaming + hints, WebSocket), >60 s recordings chunked
- [x] Instant Next (prefetch after reading, re-verified), pre-spoken words, 30x smaller pictures
- [x] Profile insights (groups, mistake patterns, pace, parent note) + game-like card check (listen-and-tap, early stop)
- [x] Read to me (karaoke), child picks the story (3 tiles, prepared one ready), gender agreement, maths word problems
- [x] Maths: own level per language (4/5 first tries up, 3 misses down), English entry, daily limit covers maths, answers survive restarts (pid carries learner, rebuilt from history), parent + teacher maths sections, eval/maths_eval.py
- [ ] You: review ~10 Nepali maths problems (templates + model) in eval/results/maths-*.jsonl
- [ ] Deploy (evening): Dockerfile w/ ffmpeg, otel/api-core pin conflict, WebSocket timeout, Secret Manager

## Brief gaps (checked against the full brief, 18 Oct)
- [x] 1. Log re-teach use (hear / parts / picture / retry + did the retry work); open re-teach with the style that worked for this child; show in parent log ("Helps most" in profile, per-story practice log)
- [x] 2. Automatic re-teach: long pause on a word (live follow-along) or same unit missed twice -> gentle re-teach card
- [x] 3. "Teach the cat" (child-sized Feynman / protégé effect): cat reads a known story with 1-2 code-chosen mistakes from the child's own confusions (घ->ग, ट->त, ि<->ी); child taps the wrong word. Maths: cat answers with the child's own mistake kind; child says right / not right and shows the answer
- [x] 4. "Why this story" for parents: plain bilingual line per story (units practised, interest used, outcome, safety), built in code
- [x] 5. Response time in adaptation: slow-but-right maths does not count toward level up; long hesitations keep a word's units practising

- [x] 7. Content controls: maths on/off, pictures on/off, themes to avoid (fixed list); planner + learner card respect them
- [x] 8. Story-based re-teach: letter mnemonic ("ख, खसीको ख"); maths step-by-step ("start with 3, count 2 more: 4, 5")
- [ ] 9. Interests in maths: prefer favourite animal/food when readable
- [x] 10. Explicit skill graph: prerequisites (matra needs a consonant, conjunct needs both letters; maths +5 -> +10 -> -10 -> 20), shown in teacher view
- [x] Onboarding (Duolingo-ABC style, 12 screens): age, languages, favourite activity, daily goal; the favourite animal is the reading buddy (merged 2026-11-29)
- [x] Private families per browser (signed cookie), family code, grown-up question, Google sign-in (optional)
- [ ] You: create a Web OAuth client (Console > APIs & Services > Credentials), origins http://localhost:3000 + the Cloud Run URL + https://learnwithathena.app; set GOOGLE_OAUTH_CLIENT_ID in .env and for deploy
- [ ] Item 6: spoken guidance for pre-readers (skipped for now)

## Tech debt / decisions pending
- [ ] Vertex quota: 429s above ~2 concurrent on gemini-3.8-flash (asia-south1). Gemini now on the `global` endpoint (2026-11-28), separate quota: re-test concurrency, request increase before public demo if it still 429s
- [ ] Gemma not served on Vertex as plain API → Model Garden GPU endpoint or Flash-Lite as cheap tier (H10)
- [x] ~~Move generation to Vertex AI~~ done (AQ. Vertex key)
- [x] Firestore store (STORE_BACKEND=firestore; round trip tested against real DB)
- [ ] Writer quality on tiny Nepali sets: pruned sentences can be ungrammatical (eval B)
- [ ] Grapheme mastery is spelling-level (ow cow/snow, oo moon/book): README limitation
- [ ] STT phrase hints may mask real child errors: eval C with/without hints
- [ ] TTS (H11): Cloud TTS has NO ne-NP voices → use gemini-3.8-flash-tts with bare text
- [ ] `rr` grapheme unused in lexicon

## Needs a human
- [ ] Native reader: spot-check `data/ne_seed_words.txt`
- [ ] Spot-check ~100 English segmentations in `data/en_lexicon_src.txt`
- [ ] Budget alert ($50) in GCP Billing
- [ ] Confirm exact submission deadline (time on 18 Oct)
- [ ] Pilot: 3–5 children, consent, Sunday midday


- [ ] Finmann technique
- [ ] onboarding screens like duolingo abc

## UX build (from docs/UX_AUDIT.md, started 2026-11-22)
Order = audit backlog §9. Each phase: DESIGN.md first → `/styleguide` → screens; then `npm run build` +
`npm run lint` (frontend), `pytest` (backend), walk-through at 360px with sound on, `graphify update .`, one commit.
IDs in brackets are audit findings (C = child, A = adult).

### UX-A Quick fixes + tap sounds
- [x] A1 DESIGN.md: child targets 76px core / 64px other (§4); tap-sound rules (§4 Sound); `useTap` (§6)
- [x] A2 `sound.ts`: `tock` sound; `tap()` with 80 ms throttle, 10 ms vibrate, silent while recording/muted
- [x] A3 `useTapSounds`: one listener on child routes, so every control sounds [C19]
- [x] A4 Touch targets: WordToken, Maths hint links, ReteachPanel close, EnglishGloss, Clap hear, LetterPractice, Teach "Show me", LearnerPick pills [C7]
- [x] A5 "Read to me" keeps a label on phones [C8]
- [x] A6 LevelUpCard gets real `learned` (`StoryScreen.tsx:344`) [C9]
- [x] A7 "New star!" draws the real star count (`ChildHome.tsx`, `learner.ts`) [C10]
- [x] A8 Clap result: lucide stars, no emoji (`ClapScreen.tsx:144`) [C11]
- [x] A9 Child copy follows the story language (LevelUpCard, StageBadge) [C12]
- [x] A10 Bilingual: time-limit screen, ParentGate, "Sounds on", "For grown-ups", "Used today" [C13, A6]
- [x] A11 Letter game: tier name, Skip, "(for the child…)", "Starting at level…" → grown-up result step [C6]
- [x] A12 Maths uses the chosen buddy, not always the cat [C14]
- [x] A13 Adult pages: `radius-md`, no `rounded-2xl` / `border-b-4` cards [A8]

### UX-B Open on the last child; switching behind the gate [C18]
- [x] B1 Remember last learner per device (localStorage `athena.lastLearner`). Server copy dropped: a cleared browser just shows the picker once
- [x] B2 `/` and `/app` open the last child's home
- [x] B2b Resume today's unfinished story instead of a new choice (`GET /api/learners/{id}/current/{lang}`; only when the story screen opens, "next story" still offers the choice)
- [x] B3 One-child families never see the picker
- [x] B4 Child's avatar (top-left, 76px) → `/switch` → ParentGate → picker; sound toggle moved to grown-ups; "For grown-ups" is a quiet text link
- [x] B5 Grown-up setting "Shared device: ask who's reading each time" (per device, in For grown-ups → This device)
- [x] B6 Spoken greeting by name on open (done in UX-C: once per app opening)
- [x] B7 3-minute tour (README + landing page, en + ne): switching child goes through the grown-up gate; Teach is named after the child's buddy. Deck slide 13: product URL

### UX-C Spoken guidance for pre-readers [P3] (replaces "Item 6" above)
- [x] C1 Fixed child phrases ne + en in `athena/phrases.py`; `/api/phrase/{lang}/{key}` (+ numbered level_up, my_answer), `/api/learners/{id}/phrase/...` (name, buddy); test keeps lines = on-screen text
- [x] C2 `SpeakButton` + `useSayOnShow` (`speech.ts`), DESIGN §6.11, on `/styleguide`
- [x] C3 Auto-speak: onboarding questions, "Who's reading", "Which story", listen-and-tap, level-up lines after praise, time-limit, Teach + Maths (problem read aloud, buddy's answer) [C1, C2, C13]
- [ ] C4 Speaker icon on home tiles → decided against for now: each activity speaks its own first line on arrival; revisit with the Today path (UX-D)
- [x] C5 Visible "tap sounds off" icon on the child home [C16]
- [ ] C6 Native-speaker review of new Nepali phrases → `eval/human_review.md`

### UX-D Today path + DoneForToday [P4, P5]
- [x] D1 DESIGN.md §6.12-6.13: `TodayPath`/`StepDots`, done for today; on `/styleguide`
- [x] D2 Day plan (`today.ts`): warm-up → story → one game; language alternates by day, game rotates through the ones left on (questions join with UX-G). Per device; "today's needs" picking can come later
- [x] D3 Child home: Today as the single primary action; free play below in one grid (fixes the half-width tiles) [C3]
- [x] D4 Done for today (`/done/<id>`): words read, new letters, spoken goodbye + tomorrow's story about their favourite animal; Home only, no autoplay [C4]
- [ ] D5 Tapping the buddy on home: sound + wiggle

### UX-E Letter Map [P2]
- [x] E1 `athena/letter_map.py` + `GET /api/learners/{id}/map/{lang}`: ten islands = ten reading levels, laid out by the child's own progress (mastered, practising, then teaching order); tests
- [x] E2 `LetterMap` (DESIGN §6.14, on `/styleguide`): zig-zag islands, child's picture on the current one, ahead = dashed (no locks), tap a letter to hear it
- [x] E3 `MapStrip` per language on the child home → `/map/<id>/<lang>`; level numbers only for ages 9+ [C5]
- [x] E4 → done as Q4 (UX-E2)

### PILOT-1 Fixes from the school pilot (2026-11-23: 6 children, class 1-3, ages 7-9)
Findings: too easy for class 2-3; English and Nepali mixed ("Leoसंग"); picked mango, got plum; some stories were random words.
- [x] P1 One script: English verifier/shape/safety reject Devanagari; Nepali rejects Latin; case-ending hint only in Nepali prompts; Nepali names only; parent note uses the Nepali name
- [x] P2 Theme = what the child picked: English food words; empty word list = not readable; unreadable favourite not offered; tile + picture from the story's own key word
- [x] P3 Stories make sense: Flash-Lite coherence judge blocks and rewrites; pruned stories must pass it and keep the key word; single-subject templates; story mode from 25 readable words; eval metrics
- [x] P4 Difficulty: 5-card tiers + screen/server pass rule match; story sizes 4-6; sentence tier; start = max(age floor, letter game incl. speed); faster climb; maths levels 4-5 + start level; teach and clap scale with story size
- [x] P4b Maths "times" for class 3: level 6 = equal groups, tables to 5 (answer, meaning check, templates, group pictures, one_group_off mistake, cat, skill mul5) — 6e3f07d
- [ ] P4c You: review the Nepali × templates (`_ne_templates` in athena/maths.py: "सीतासँग ३ वटा थाल छन्। हरेक थालमा ४ वटा केरा छन्। जम्मा कति केरा छन्?") + a few model-written ones; log in eval/human_review.md
- [ ] P4d Check the group-box pictures at 360px (up to 10 groups of 5) and put the equal-groups picture on /styleguide (DESIGN.md §6)
- [ ] P4e Level-up line into level 6 still says "अब ठूला अङ्क! / Bigger numbers next!": add a "groups next" phrase (text + audio)
- [ ] P4f Level 7: sharing equally (÷, no remainder, reuses the level-6 facts); level 8: × and ÷ mixed, tables to 10. Until then level 6 is × only (a level-5 child stops seeing + and −)
- [ ] P4g eval/maths_eval.py: add level-6 presets
- [x] P5a Eval after the fixes (eval/results, 2026-11-23, n=8 per language; old baseline 20261018-225811 n=50):
  - size 2: Nepali fallback 37.5% (old 32%), English 0% (old 2%); coherent 100% / 100%; theme word 88% / 83%; mixed script 0 / 0; ~$0.003 per story
  - size 4 (large letter sets): Nepali fallback 62.5%, English 37.5%; coherent 100%; theme word 88% / 88%; mixed script 0
  - story size is now capped by readable words (progression.size_cap): Nepali size 4 with 54 letters fell back 7 of 8
- [x] P10 Word list instead of a story (2026-11-24, Idika, 9, English): t/o/n/e demoted at once and sat out, and "the/to/a/I" never taught (the letter game shows 4 of 8 tricky words; tricky words aren't in the teaching order). Now: core letters are practised, never sat out (`mastery.CORE`); "a"/"I" come with their letters and the core tricky words come together once 3 are read (`lexicon.implied`); a word list never carries the failed draft's title. Idika: 385 -> 927 readable words; 4 live stories, 0 word lists
- [x] P11 Stories that make sense at today's speed (2026-11-27; grader `eval/grade_stories.py`, writer model + thinking, eval only). Pilot stories graded 7% (ne) / 0% (en) logical. Now: plan before writing; sense check blocks only real breaks (no referent, broken grammar, unconnected, nonsense) and passes on timeout; three plots from code to pick from; common English story words always in the bank; mixed-gender groups take plural गए. Size 2 logical ne 60->83%, en 12->57%, p50 ne 10.2->5.6 s, en 4.6->6.4 s; size 3 logical ne 50->60%, en 12->29%, p50 ne 10.2->8.6 s, en 12.2->5.7 s (n=5-8 each: noisy)
- [ ] P11b You: review `eval/story_review_batch_3.md` (10 English, 10 Nepali)
- [ ] P11c English size 3 still 29% logical: filler words; try an English example per size and a "words to avoid as filler" list
- [ ] P10b A misread word counts against every letter in it: blame only the likely letter(s) (alignment of what was heard)
- [ ] P10c Teach tricky words to children who read none yet (they're not in the teaching order)
- [ ] P5b Nepali size 4-6 still falls back often (pruned/template) when a letter or two is missing: try word-bank-first prompts for long stories
- [x] P6 Speed (2026-11-23): one Flash-Lite review for safety + sense (was two calls in a row; ~1.2-1.7 s now), thinking minimal; prepared stories no longer thrown away for capped children; eval passes the child's gender. Size 2 p50: Nepali 7.5 s (was 11.5-13.3), English 6.4 s (was 9.2-13.0); fallback 25% / 0%
- [x] P7 Gender everywhere (pilot: a girl was called "him"): English story + maths prompts get she/her or he/him from the recorded gender (or the name when the pronoun isn't readable yet); the review checks pronouns and verbs about the child; parent notes get the gender. Live: 6 English stories, 0 wrong pronouns
- [x] P8 No daily cap: "Read more" starts another round of the path (the parent's limit is the only limit); a week strip of days read (from server reading times, never a streak to lose) on the home and the done screen
- [x] P9 One daily time: onboarding's "how long each day" (15/30/60/no limit, chosen by the grown-up) is the time limit (it was a separate goal, so the grown-ups page showed "no limit"); parents can pick 15/30/60 or type 5-240
- [x] P6b Slow tail: hedged writer calls (a second call after 6 s; first usable draft wins). Eval: worst writer call 26.7 s -> 11.7 s; medians move with the model's own speed (this run's median call was slower: 2.9 s vs 2.1 s)
- [ ] P5 Measure: eval before/after (fallback, coherent, theme word, mixed script); native review of size 4-6 Nepali; second pilot with the same children

### UX-E2 Quest home (user feedback on UX-E: locks, follow progress, quest look, less crowding)
- [x] Q1 `athena/quest.py` + `GET /api/learners/{id}/quest/{lang}`: start (placement) → letter levels left → bigger stories (never blocking) → faster reading; locks after the current stop; placement stored as `settings.placed_<lang>`; tests
- [x] Q2 `QuestPath`: winding path, locks, current stop with today's reading, done-stop sheet of letters, locked tap speaks (DESIGN §6.14, `/styleguide`)
- [x] Q3 Child home = quest + one Play button; free play moved to `/play/<id>`; नेपाली | English switch; removed the Today tile, My letters strips and `/map`
- [x] Q4 (was E4) Story result and level-up card: no level numbers under 9 ("You reached a new stop on your path!")
- [ ] Q5 Understanding stops on the path, with UX-G
- [x] Q6 Game look (user feedback): one screen, only the map scrolls, opens on the child; child's picture is the current stop (tap = today's reading); gold medals for done; no "Level N"; `QuestScenery` (terraces, hills, Himalaya, prayer flags), more scenery on wide screens
- [ ] Q7 You: check the quest map on a real phone (scroll feel, centring after a language switch)

### UX-F Parent plan, growth, weekly days [P1, P4]
- [x] F1 Plan: days a week + usual time (`PUT /plan`, settings); the daily time is the limit (P9) [A3]
- [ ] F2 Onboarding: grown-up plan step at the end; goal auto-written from placement + age
- [x] F3 Plan editable in the parent view (`PlanCard`)
- [x] F4 Progress over time without snapshots: read back from each reading's letter changes (`athena/growth.py`); tests [A1]
- [x] F5 `GrowthCard` (start → now, level line, speed vs a guide), `WeekDays` ("N of M planned days"), `AskYourChild` (DESIGN §6.15-6.16)
- [x] F6 Parent view: growth, plan and one thing first; only the languages the child learns [A4, A5]
- [x] F7 .ics calendar export (`/plan.ics`, Nepal's Sunday-Friday week)
- [x] F7b Google sign-in: "Add to Google Calendar" straight in (browser token, `calendar.events`, stable event id updates on re-add; `/plan/event`), .ics kept beside it; "Own time" custom reading time. Console scope added 2026-11-25
- [ ] F7c Check Google Calendar add end-to-end in a browser (consent popup, update on plan change); `PlanCard` on `/styleguide`
- [ ] F8 2-weekly letter-game check-in inside the Today path [C15]

### UX-G Checking understanding [P7, C17]
- [x] G1 Questions written by Flash-Lite in the background after a story is published (`athena/questions.py`), not by the writer, so stories are never slower; 1 / 2 / 3 by age
- [x] G2 Code checks: answer in the story (its sentence kept for "look back"), wrong options not in it, all three have pictures (`concrete_noun`), one script, blocklist; tests
- [x] G3 Flash-Lite answerability check (blind to the answer, must pick it); pure-code fallback "What was in the story?"
- [x] G4 `QuestionCard` (DESIGN §6.17, on `/styleguide`): spoken question, 3 picture tiles, look-back sentence on a miss; after the first reading, before Today's next step
- [x] G5 Read-aloud-then-ask when decoding was poor: "Let's listen to the story together first", the story reads itself, then the questions (first-try results stored per language + a history event per answer). You: check with a real mic (H7)
- [x] G6 Stories only get bigger when the last 5 first-try answers are at least half right (`progression.understands`); parent GrowthCard "understood N of M"
- [ ] G7 Eval: answerability rate, wrong-option validity, native review

### UX-H The story as a book (user request 2026-11-29)
- [x] H1 `BookPages` (DESIGN §6.25): measured pages of whole sentences, never a scroll; back / dots (bar over 5 pages) / next (76px); swipe, arrow keys; page-turn animation + `flip` sound; reading aloud turns the page itself, next pulses at a page's last word
- [x] H2 Open book on wide landscape screens: picture left page, text right page with the fold; phones: picture on top, text up to two thirds; one picture per story (user decision: no extra image cost)
- [x] H2b Realistic turn: the old page is a leaf that swings round the spine with shading, its plain back lands over the picture page, a shadow passes over the new page; paper pages (`page`), stacked edges, spine shadow, the open book on its `book-cover`
- [ ] H3 You: try on a real tablet and phone (swipe feel, flip speed, auto-turn while reading a long story)

### UX later
- [ ] Spoken retell ("Tell the cat what happened")
- [ ] Weekly email / web push to the parent (never the child)
- [ ] Class heatmap for teachers [A9]; printable pack
- [ ] Pilot per age band (4–5 and 9–10 alone, 6–8 in pairs)

## Before the Grand Finale (4th December)
- [ ] Move deploy instance region to SG
- [ ] Bigger ready-made shelf (run a few days before the demo; image quota is slow): top up to 10
      stories per demo child and language, then commit `data/shelf/` and deploy.
      `.venv/bin/python scripts/make_shelf.py --top-up --n 10 --only sita/ne --only sita/en --only ram/ne --only ram/en --only leo/en`
      Read a few Nepali ones before committing (native review).
- [ ] Quota: no adjustable Gemini quota in the console (checked 2026-11-27: shared quota), so
      nothing to request. Keep the shelf + busy fallback plan; global endpoint optional.