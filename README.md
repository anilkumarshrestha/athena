# Athena

**A reading friend that writes stories for one child.** For children aged 4–10 learning to read,
starting with Nepali and English.

Athena finds out exactly which letters, vowel signs and sounds a child can read, then writes a
short illustrated story about the things they love (their favourite animal, food, game) using
**only** those letters. The child reads it aloud, Athena follows each word, helps where they get
stuck, and the next story grows with them.

> **Model proposes, code decides.** Gemini writes; a deterministic verifier checks every word.
> In 400 evaluation stories, **0 words a child could not read** reached a child.

**Live demo: https://learnwithathena.app** (Chrome recommended, allow the microphone)

---

## Try it in 3 minutes

1. Open the demo, press **Start**, then **Continue without an account**, then **Skip, try demo**.
   You get your own private copies of three demo children, each with a sample week of progress.
2. Tap **Leo** → **English**. The child's home is a quest map; today's reading is one path:
   a short warm-up (tap a letter to hear "d for dog"), a story the child picks from three, one
   game, then a Done screen. The story reads itself once, then it's the child's turn: press the
   microphone and read aloud; words light up as you read. Tap any word for help ("t for tent,
   a for apple"). Picture questions after the story check it was understood.
3. Switch to **Sita**: tap Leo's picture (top left). Changing reader is for grown-ups, so it asks
   the grown-up question first (type the number words as digits); then tap **Sita** → **नेपाली**.
   Every word uses only letters Sita knows. Press **Show in English** under the story to read it
   (romanised + translated).
4. From **Play** try **Teach the buddy** (the child's reading buddy reads with mistakes and the
   child catches them), **Clap the word** (tap once for each part of a word, with music) and maths.
5. Open **For grown-ups** (type the number words as digits), then a **Parent view**: tabs for
   Today, Progress (growth, reading speed, what is hard), Stories (why each was written) and
   Settings (time, content controls, the child's answers, a reading plan for Google Calendar).

The interface is in English by default; switch to नेपाली at the top of the page.

---

## The problem

Every child who struggles to read struggles in a specific way. In Nepal, children learn to decode
two scripts at once, Nepali (Devanagari: 36 consonants, 12 vowel signs, hundreds of conjuncts)
and English, from fixed books that cannot match what each child can already read. A book with one
unknown letter on every page is a book the child cannot read alone.

Reading apps choose a book for the child from a fixed library. **Athena writes one**: for this
child, today, with exactly their letters, and proves it fits before showing it.

## What it does: the whole learning loop

| Step | In Athena |
|---|---|
| **Assess** | A 2-minute, game-like letter check ("Help the bird cross the river!"): listen-and-tap cards, stops early when it has enough. Places the child's known letters and story level. |
| **Profile** | Reading level 1–10 per language (with a progress bar to the next), letters mastered and practising, story size, maths level, pace (words per minute), mistake patterns (e.g. breathy vs plain letters घ/ग), what re-teaching works for this child, interests. |
| **Today's reading** | One short path a day on a quest-map home: warm-up, a story, one game, done. Every instruction is spoken (many children cannot read them yet), every tap makes a sound, core buttons are at least 76px. |
| **Adaptive lessons** | Stories written for the child's letters, about their favourite animal/food/game, sometimes with one of their best friends in them. The child picks one of three. Each story brings back up to three words the child recently misread (only if they can read them now), avoids the themes of the last stories, and its shape grows with the story size (1–6): repeated patterns, then a sequence, then a plot with a line of speech. Start size comes from age and the letter game. Picture questions after each story check understanding. Maths word problems they can read, levels 1–6 (adding to 5 up to times tables to 5). |
| **Detect confusion, re-teach differently** | Live follow-along notices long pauses and repeated mistakes on one letter, then opens a help card on its own: hear it, see its parts, see a picture, tie the letter to a known word ("ख, खीरको ख", "d for dog"). It learns which way works best for each child. Never says "wrong". |
| **Teach the buddy** | A child-sized Feynman technique: the child's reading buddy reads with mistakes chosen from this child's own confusions, and the child taps the word it got wrong. In maths the buddy sometimes answers first and the child checks it. |
| **Clap the word, with music** | Phonological awareness through rhythm: the child taps once for each part of a word (सी·ता, rab·bit), over a soft music bed. The first word shows itself first. Beats are counted in code. Music by Lyria, made once and shipped. |
| **Mastery over time** | A letter is mastered after three good sessions and goes back to practice after two misses. New letters come in the order that unlocks the most new words (2.8× more readable words at 40 letters than the textbook order), respecting a skill graph (a conjunct needs both its letters). |
| **Parents** | Growth first, then the plan and one thing to do at home. Letters learned, reading speed over time, struggle alerts, mistake patterns, why each story was written (including the hard words it brings back), reading level and progress, a reading plan for Google Calendar, daily time limit, content controls, every story and reading reviewable. |
| **Safe and motivating** | Every story screened for child safety; first name only; no audio kept; a reading level with a progress bar, a calm level-up card and a daily goal, no streak pressure; private families; a grown-up question in front of grown-up pages. |

## Guarantees: what code decides, not the model

- **Readable, always.** Nepali words are decomposed into aksharas (letter + vowel sign + marks,
  conjuncts); English words are checked against a phonics lexicon of grapheme spellings. Any word
  with a unit the child has not learned is rejected and fed back to the writer (up to 3 drafts),
  then verified fallbacks (keep the good sentences, verified templates). The final check is an
  assertion: a story with an unreadable word cannot be shown.
- **Story shape.** Sentence count, words per sentence and word length per level, enforced like letters.
- **Stories make sense.** The writer plans the plot first; one Flash-Lite review call checks
  safety and sense together, and a real break (not a style quibble) blocks the draft and asks
  for a rewrite. If the review call fails or times out, safety counts the story as unsafe (a
  verified template is shown) and the sense check lets it through.
- **One script, the right child.** English stories reject Devanagari and Nepali stories reject
  Latin; pronouns and Nepali verb forms follow the child's recorded gender; the theme is the one
  the child picked.
- **Fallbacks stay stories.** When no draft passes (or the model is unavailable), the child gets a
  verified template story (Nepali and English) or a ready-made story the verifier passes for this
  child, before ever a bare word list; the picture is then drawn from the fallback's own text.
- **Maths is computed, not generated.** Code picks the numbers (answers spread evenly), checks
  the problem is readable, uses exactly those numbers, asks a question, and computes the answer.
  A separate check confirms the story adds or takes away as it should.
- **Child safety before display.** A blocklist plus a Gemini Flash-Lite screen that fails closed;
  an unsafe story is replaced with a verified template.
- **Reading is scored on what you can hear.** Speech-to-text output is aligned to the story; only
  audible differences count (Nepali vowel length and श/ष/स sound alike and are not penalised).
- **Explanations from data.** "Why this story", mistake patterns and progress are built in code
  from logged facts, never invented by a model.

## Measured

| | Nepali | English |
|---|---|---|
| Stories generated in evaluation (4 full runs, October) | 200 | 200 |
| **Unreadable words shipped** (every run) | **0** | **0** |
| Clean on the first draft (current code, 48 stories) | 27% | 48% |
| Rescued by a verified fallback (current code) | 40% | 8% |
| Median time to a verified story (current code) | 8.1 s | 6.2 s |
| Text cost per story (incl. retries, current code) | $0.005 | $0.002 |
| Live follow-along delay after a word | 0.1 s | 0.3 s |

- Full runs: `eval/results/20261017-191030`, `20261017-195125`, `20261018-112925`, `20261018-225811` (`.summary.json`), each `EVAL SUCCESS`.
- Current code (plan first, strict sense check): six runs of 8 stories per language,
  `eval/results/20261127-*.summary.json`, each `EVAL SUCCESS`, 0 mixed-script stories. Time and
  cost rose from October because each story is now planned and checked for sense; Nepali first
  drafts pass less often since the writer follows stricter grammar rules (gender, names, plurals),
  and the verified fallbacks still deliver every story.
- **Coverage:** choosing new letters by unlock value + skill graph: 209 readable Nepali words at 40
  letters vs 75 in textbook order (2.8×). `eval/results/coverage_ne.csv`, `coverage_en.csv`.
- **Maths:** 60 generated problems, 0 shipped failing a check; Nepali first-draft pass 50% → 70%
  after adding name, gender and plural rules (`eval/results/maths-*.summary.json`).
- **Cost:** about $0.08 per illustrated story, about 85% of it the picture; word pictures and voice are
  cached and shared by all children (each Nepali clip is checked once by Flash-Lite before it is kept).
  Gemini Flash's offer price ends 2026-12-31; after that text costs double, about $0.09 a story.
- **Native-speaker review** of generated Nepali (honorifics, gender agreement, idiom) and the fixes
  it led to: [eval/human_review.md](eval/human_review.md).
- **After the pilot** (smaller runs, 8 stories per language each, `eval/results/202611*`): every
  run `EVAL SUCCESS`, still 0 unreadable words and 0 mixed-script stories. Stories that make
  sense at the smallest size (strict grader, `eval/grade_stories.py`): Nepali 60% → 83%,
  English 12% → 57%. Slowest writer call 26.7 s → 11.7 s with hedged calls.
- 333 automated tests (`pytest`), including a strict fake Firestore.

## School pilot

Six children in classes 1–3 (ages 7–9) used Athena at Bagmati Boarding School on 2026-11-23
and 24. Classes 2 and 3 read both English and Nepali stories with little help; class 1 struggled
with some words but learned as they went. Everyone enjoyed the maths game and seeing friends'
names in a story. What we changed because of it (too few instructions, stories too easy for
class 2–3, stories that did not make sense, mixed scripts, wrong pronouns, and more), with
commits and measurements: [docs/FEEDBACK.md](docs/FEEDBACK.md) and
[docs/UX_AUDIT.md](docs/UX_AUDIT.md).

## Built on Google Cloud and Gemini

| Need | Service |
|---|---|
| Story writer | **Gemini 3.8 Flash** on **Vertex AI** (structured output, low thinking) |
| Agent mode | **Agent Development Kit (ADK)**: an agent that must pass a `verify_story` tool, used for background stories (fewer fallbacks, time hidden) |
| Safety screen, maths meaning check, English gloss | **Gemini 3.1 Flash-Lite** |
| Illustrations, word pictures, avatars | **Gemini 3.1 Flash Image** |
| Voice (Nepali has no Cloud TTS voice) | **Gemini TTS**, language-coded (`ne-NP`, `en-US`) |
| Music (jingles, background beds) | **Lyria** on Vertex AI, generated once and shipped |
| Scoring a reading | **Cloud Speech-to-Text v2, Chirp 3** with phrase hints |
| Live follow-along | **Cloud Speech-to-Text** streaming over a WebSocket |
| Hosting | **Cloud Run** (API, WebSocket and the React app in one container), scales to zero |
| Learners, open stories and history | **Firestore** (source of truth: any instance serves any request) |
| Story pictures | **Cloud Storage** (private, served through the API) |
| Secrets | **Secret Manager** (Gemini key, cookie signing key) |
| Sign-in (optional) | **Google Identity Services** |

![Athena architecture: browser, Cloud Run service (story pipeline, reading and adapting, help and practice), Google Cloud services](docs/architecture.png)

Source: [docs/architecture.svg](docs/architecture.svg).

## Safety and privacy

- First name only; every profile answer is a fixed choice (favourite animal, food, game, a general
  setting, never an exact place). Free text never reaches a model prompt.
- **No audio is ever stored.** Recordings are scored in memory and dropped; only the transcript of
  a known story is kept, so a parent can review it.
- **Private families.** Each browser gets its own family (a signed, HttpOnly cookie); the server
  only returns that family's children, so one family can never see another's. A family code or
  Google sign-in opens the same family on another device. Deleting a child deletes their history.
- **Grown-up question** (type number words as digits) in front of parent and teacher pages.
- Rate limits on every model-backed endpoint; children's data, keys and caches are never in git or
  the container image.
- Parents control daily time, maths, "Teach the cat", story pictures and themes to avoid.

## Limitations (honest)

- Nepali stories rely on a seed vocabulary plus the verifier; very early learners (under ~15
  readable words) get letter practice instead of a story.
- English is checked at the spelling level (one "ow" for cow and snow).
- Reading-aloud scoring was used by six children in the pilot, but its accuracy on children's
  voices has not been measured formally; speech hints can hide a real mistake (we drop hints when
  re-trying a single word).
- Image generation is quota-limited; a missing picture never blocks a story.
- The post-pilot changes were measured in small runs (8 stories per language), not a full
  200-story run. English stories at size 3 make sense only 29% of the time on the strict grader.

---

## Developer guide

### Quick start

```bash
# 1. Python backend
python3 -m venv .venv
.venv/bin/pip install -e '.[dev]' -c constraints.txt
cp .env.example .env          # then fill it in, see "Configuration"

# 2. Frontend (Node 22)
cd frontend && npm install && cd ..

# 3. Run (two terminals)
.venv/bin/uvicorn athena.api:app --port 8077 --reload
cd frontend && npm run dev
```

Open **http://localhost:3000**.

| Tool | Version | Notes |
|---|---|---|
| Python | 3.12+ | `constraints.txt` pins the versions the tests pass with |
| Node | 22+ | Vite 8 needs ≥ 20.19 |
| gcloud CLI | any | For Speech-to-Text, Firestore, Cloud Storage and deploy |
| ffmpeg | any | Long recordings, picture resizing |

### Configuration

All settings come from `.env` (read by `athena/config.py`). Never commit `.env`; it is git-ignored.

| Variable | Default | Meaning |
|---|---|---|
| `GEMINI_API_KEY` | | Vertex AI API key (`AQ.…`) or AI Studio key (`AIza…`) |
| `GOOGLE_GENAI_USE_VERTEXAI` | `false` | `true` for a Vertex key (recommended) |
| `GOOGLE_CLOUD_PROJECT` | | Project ID (Speech-to-Text, Firestore, Storage) |
| `WRITER_MODEL` / `IMAGE_MODEL` / `SAFETY_MODEL` | `gemini-3.8-flash` / `gemini-3.1-flash-image` / `gemini-3.1-flash-lite` | Models |
| `WRITER_ENGINE` | `loop` | `loop` (code feedback loop) or `adk` (ADK agent with a verifier tool) |
| `STORE_BACKEND` | `file` | `file` (`state/`) or `firestore` |
| `FIRESTORE_PREFIX` | empty | Collection prefix, e.g. `dev_` |
| `MEDIA_BUCKET` | empty | Cloud Storage bucket for story pictures; empty = local `media/` |
| `GOOGLE_OAUTH_CLIENT_ID` | empty | Web client id for "Sign in with Google" (public); empty hides the button |
| `FAMILY_SECRET` | local file | Cookie signing key; set from Secret Manager in production |
| `MIN_INSTANCES` / `MAX_INSTANCES` / `CONCURRENCY` | `0` / `3` / `80` | Deploy only (`scripts/deploy.sh`). `MIN_INSTANCES=1` on demo days (no cold start). Instances share nothing in memory that matters (see Deploy) |
| `PROXY_HOPS` | `1` | X-Forwarded-For entries our proxies append; rate limits count the caller from the right. `deploy.sh` checks it after deploying |
| `CACHE_MAX_MB` | `300` | On-disk caches (audio, timings, glosses, names) are trimmed above this: on Cloud Run the disk is memory |

A Vertex key only works with `GOOGLE_GENAI_USE_VERTEXAI=true` (otherwise `403 API_KEY_SERVICE_BLOCKED`).

### Pages

| Path | Page |
|---|---|
| `/` | Landing page (`/start`, `/start/child`: start steps) |
| `/app` | Who's reading today? (`/switch`: change reader, behind the grown-up question) |
| `/child/<id>` | A child's home: the quest map |
| `/new` | Onboarding (one question per screen), then `/check/<id>/<lang>` (letter game) |
| `/warmup/<id>/<lang>`, `/read/<id>/<lang>`, `/done/<id>` | Today's reading: warm-up, story, Done screen |
| `/play/<id>`, `/maths/<id>/<lang>`, `/teach/<id>/<lang>`, `/clap/<id>/<lang>` | Games |
| `/grownups` | For grown-ups (behind the grown-up question): parent and teacher views, account, family code |
| `/parent/<id>[/today\|progress\|stories\|settings]`, `/parent/<id>/story/<story>` | Parent view tabs, story review |
| `/mastery/<id>` | Teacher view |
| `/styleguide` | Components from [DESIGN.md](DESIGN.md) |

Full API schema: http://localhost:8077/docs. After changing API models, regenerate the frontend
types: `cd frontend && npx openapi-typescript http://localhost:8077/openapi.json -o src/api-types.ts`.

### Tests and evaluation

```bash
.venv/bin/pytest                                    # 333 tests, no network
cd frontend && npm run build                        # type-checks the frontend
.venv/bin/python -u eval/run_eval.py --n 50 --workers 2   # Eval A: 100 stories, ~20 min
.venv/bin/python eval/grade_stories.py eval/results/<stamp>.jsonl   # Eval B: do the stories make sense?
.venv/bin/python eval/maths_eval.py --n 20          # maths problems
.venv/bin/python scripts/coverage_curve.py          # letter order coverage curve
```

The eval's last line is the verdict (`EVAL SUCCESS` / `EVAL FAILED`); a run fails if any shipped
story has a violation. Keep `--workers 2`: Vertex returns 429 above about two concurrent calls.

### Scripts

| Command | What it does |
|---|---|
| `scripts/generate.py ne_basic --name सीता` | One story from a preset, with the verifier log |
| `scripts/make_avatars.py` | Draw the 15 avatar characters into `frontend/public/avatars` |
| `scripts/warm_pictures.py` | Draw every letter-anchor picture ahead of time (`media/pictures`) |
| `scripts/warm_sounds.py` | Synthesise fixed phrases (letter game, praise, instructions) into `media/sounds` |
| `scripts/make_music.py` | Make the music once with Lyria into `frontend/public/music` |
| `scripts/make_shelf.py` | Write the ready-made shelf stories for the demo children into `data/shelf/` |
| `scripts/smoke.py` | One call to each model Athena depends on: OK/FAIL and latency |
| `scripts/read_probe.py` | Read-aloud end to end with synthetic speech (a plumbing check, not accuracy) |
| `scripts/build_ne_seed.py`, `scripts/build_en_lexicon.py` | Rebuild the word data |
| `scripts/deploy.sh` | Deploy to Cloud Run (Secret Manager, bucket, service account, Firestore) |
| `scripts/scalecheck.py <url>` | Against a deploy: one story started, read and closed across instances, then 20 families in parallel |

### Deploy

```bash
./scripts/deploy.sh                    # needs gcloud logged in, a project with billing, Firestore (Native) created
MIN_INSTANCES=1 ./scripts/deploy.sh    # demo day: no cold start
```

Builds with Cloud Build from source (`.gcloudignore` decides what is uploaded: pre-drawn pictures
and sounds yes; `.env`, `state/` and caches never), deploys to Cloud Run in asia-southeast1 (Gemini on the Vertex `global` endpoint), the
Gemini key and cookie key from Secret Manager, and Firestore for learners. Instances default to
min 0 / max 3; `MIN_INSTANCES` / `MAX_INSTANCES` / `CONCURRENCY` come from the shell, else `.env`.

**Scaling out.** Any instance serves any request. Firestore is the source of truth for learners,
accounts and open stories; each instance's memory is a cache, checked against Firestore at most
once a second per learner or story and updated in place when another instance wrote since.
Spoken audio and word timings are shared through the bucket. Session affinity keeps a browser on
one instance when it can, so most reads find nothing new. Per instance, on purpose: rate limits
(so the global caps are per instance), the prepared next story, and model caches; a miss there
costs time or money, never an error. Open maths and "teach the cat" rounds take their progress
from their history events, so answers on any instance count; a maths first try (which moves the
level) is claimed once in Firestore.
Two instances changing the same child at once: a save only lands over the version it read, else it
re-reads and merges (appends from both kept; a value both changed: the later one, logged). A story
is closed once whichever instance gets the second "done", and readings are appended, not replaced. The real ceiling
at scale is Gemini quota, not instances. Check a deploy with
`MIN_INSTANCES=2 ./scripts/deploy.sh`, then `.venv/bin/python scripts/scalecheck.py <url>`. The service
account gets least privilege, including `roles/aiplatform.user` (without it every Gemini call is
`403 PERMISSION_DENIED` and stories fall back to templates). Add the service URL to the OAuth
client's authorized JavaScript origins for sign-in, plus the custom domain (https://learnwithathena.app).

### Project layout

```
athena/
  verifier/        nepali.py (akshara decomposition), english.py (phonics lexicon), shape.py
  agents/          planner.py, writer.py, adk_writer.py (ADK), illustrator.py, picture.py, coach.py
  assess/          stt.py (Chirp 3), stream.py (live), align.py (scoring), live.py, parts.py
  generate.py      writer -> verifier loop, verified fallbacks
  safety.py, coherence.py, fallback.py       safety + sense review, template stories
  mastery.py, progression.py, skills.py      mastery rule, letter order, skill graph
  stages.py, diagnostic.py                   reading level 1-10, letter game placement
  maths.py, maths_progress.py                maths problems, levels 1-6, progress
  reteach.py, teach.py, why.py, gloss.py     help card, Teach the buddy, "why this story", English gloss
  questions.py     picture questions after a story
  quest.py, shelf.py                         quest-map home, ready-made shelf stories
  growth.py, insights.py, dashboard.py       parent and teacher views
  phrases.py, tts.py, narration.py           spoken child instructions, voice, "Read to me"
  clap.py          Clap the word: beats per akshara / syllable
  family.py, store.py, firestore_store.py, history.py, demo.py   families, persistence, sample week
  api.py           FastAPI app (API, WebSocket, serves frontend/dist)
frontend/          React + TypeScript + Tailwind v4 (tokens from DESIGN.md)
data/              Nepali seed words, English lexicon and tricky words, shelf stories
eval/              run_eval.py, grade_stories.py, maths_eval.py, results/, native reviews
scripts/           CLI tools, deploy.sh
tests/             pytest suite
docs/              FEEDBACK.md (feedback log), UX_AUDIT.md, architecture diagram
DESIGN.md, TODO.md visual system, task tracker
```

### Troubleshooting

| Symptom | Fix |
|---|---|
| `403 API_KEY_SERVICE_BLOCKED` | Vertex key used against AI Studio: `GOOGLE_GENAI_USE_VERTEXAI=true` |
| `429` during eval | Too many parallel calls: `--workers 2` |
| A picture never appears | Image quota; the story still shows, `image_status` becomes `failed` |
| No microphone | Allow it in the browser; it needs HTTPS or localhost |
