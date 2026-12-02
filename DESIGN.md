# Athena — DESIGN.md

The visual system for Athena. **Every UI change follows this file.** If a screen
needs something not defined here, add it here first, then use it.

Two surfaces, one token set:

- **Child surface** — story, read-aloud, feedback. A picture book. Big type,
  almost no chrome, bright sky paper, playful colors.
- **Adult surface** — teacher grid, verifier log, eval charts, printable pack.
  A calm instrument panel. Dense, precise, quiet.

Both sit on the same light sky background and share all semantic colors. They
differ in type size, density and font.

Light mode only. Classroom tablets in daylight; the printable pack is paper.
No dark theme for the demo.

---

## 1. Principles

1. **Content is the hero.** The story and its illustration own the child
   screen. UI chrome is a guest.
2. **Meaning before decoration, except the child accents.** Outcome, mastery
   and interactive colors always mean something. On the child surface only,
   four accents (`sun` yellow, `coral` red, `leaf` green, `sky` blue) may
   decorate avatars, tiles and button edges. They never carry state.
3. **Never color alone.** Every semantic state also differs by shape, fill or
   line style, so it survives colorblindness and black-and-white printing.
4. **Devanagari is first-class.** Every font choice must render conjuncts
   (क्ष त्र ज्ञ श्र) cleanly at both 14px and 48px. Test with real words.
5. **Show the machine honestly.** The verifier log and eval views look like
   instruments: monospace, aligned, no marketing gloss.

---

## 2. Color

All values are WCAG-checked against `paper` (#EAF6FF). Ratios in brackets.

### Neutrals (cool sky)

| Token | Hex | Use |
|---|---|---|
| `paper` | `#EAF6FF` | Page background, both surfaces |
| `paper-sunken` | `#D9EDFB` | Wells, table header rows, code/log background |
| `card` | `#FFFFFF` | Raised surfaces: story card, panels |
| `page` | `#FFFBF0` | The story book's paper (§6.25): warm white, ink on it 14:1 |
| `page-edge` | `#E6DCC3` | The book's page edges and the fold line |
| `book-cover` | `#24508A` | The book's cover, showing round the open pages on wide screens |
| `panda-fur` | `#F07A26` | Pip the red panda's orange fur (§6.27) |
| `panda-shade` | `#D9561F` | Pip's darker orange: the stripes under the eyes |
| `panda-cream` | `#FDEBD3` | Pip's face, ear rims and belly |
| `panda-dark` | `#7A4022` | Pip's paws, feet, inner ears and tail rings |
| `panda-line` | `#2A1A14` | Pip's outlines, eyes and nose |
| `line` | `#CFE3F2` | Default 1px borders, dividers |
| `line-strong` | `#8FB4D0` | Input borders, unseen-unit outlines, focus-adjacent |
| `ink` | `#1E2A4A` | Primary text, story text (13:1) |
| `ink-2` | `#3A4A6B` | Secondary text, labels (8:1) |
| `ink-3` | `#55658A` | Tertiary text, captions, axis labels (5:1) |
| `ink-4` | `#9AA8C2` | Disabled, placeholder, decorative only — **never body text** (2.5:1) |

Never use pure black `#000` as a text color. `card` is white `#FFFFFF`.

### Interactive

| Token | Hex | Use |
|---|---|---|
| `primary` | `#1D6FE8` | Buttons, links, focus ring, selected state (4.6:1) |
| `primary-hover` | `#1558BD` | Hover / pressed |
| `primary-soft` | `#D9E8FF` | Selected row, active tab background |
| `on-primary` | `#FFFFFF` | Text on primary |

`primary` is **only** for things you can press or things that are selected.
It is never used for headings, illustrations or decoration.

### Child accents (child surface decoration only)

| Token | Fill | Edge (3D bottom border) | Soft |
|---|---|---|---|
| `sun` | `#FFC800` | `#D19F00` | `#FFF3BF` |
| `coral` | `#FF5A5F` | `#D13B40` | `#FFE3E3` |
| `leaf` | `#3DBB4F` | `#2A9239` | `#DDF6E0` |
| `sky` | `#38A8FF` | `#1C86D6` | `#D6EEFF` |

Text on `sun` uses `on-sun` `#4A3600`; text on the others is `ink` or `soft`
backgrounds. Chunky buttons: fill + `border-b-4` in the edge color; pressed =
`translate-y-1` and `border-b-0`. Cycle accents across learner tiles by index.
Never use an accent to signal state.

### Medal (quest path only)

| Token | Fill | Edge | Soft |
|---|---|---|---|
| `gold` | `#F2B705` | `#B07A00` | `#FFF1C2` |

A finished quest stop is a gold medal (§6.14): `gold` fill, `gold-edge` 3D bottom border, a
2px `gold-soft` inner rim, and a tick (shape, not colour alone). Text/icons on `gold` use
`on-sun`. Only for done stops and the trail behind the child; never decoration.

### Brand

| Token | Hex | Use |
|---|---|---|
| `crimson` | `#C8102E` | Logo mark only. Nowhere else — red-family colors mean "error" in this app |

### Reading outcomes (per word, after read-aloud)

Each outcome has an ink color (text/border) and a soft color (background).
Each also has a **shape**, which is mandatory.

| Outcome | Ink | Soft | Shape (mandatory) |
|---|---|---|---|
| `correct` | `#268A3B` | `#DDF6E0` | Solid 3px underline |
| `substituted` | `#996300` | `#FFF1B8` | Wavy 2px underline |
| `omitted` | `#C62828` | `#FFE1E1` | Dashed 2px outline around word, word text at `ink-3` |
| `self_corrected` | `#0A7F8F` | `#D6F3F7` | Solid underline + small filled dot above word end |
| `inserted` | `#7041D0` | `#ECE4FB` | Caret marker `‸` between words; extra word shown on tap only |
| `pending` | `ink-4` | none | No underline. Default before reading |

All ink colors pass 4.5:1 on both `paper` and their own soft background.

### Mastery states (per unit)

| State | Fill | Border | Glyph color |
|---|---|---|---|
| `mastered` | `correct` ink `#268A3B` | same | `on-primary` |
| `practicing` | `substituted` soft `#FFF1B8`, bottom half filled with `#996300` at 25% | 2px `#996300` | `ink` |
| `unseen` | transparent | 2px dashed `line-strong` | `ink-3` |
| `excluded` (demo: deliberately removed) | `paper-sunken` | 2px `line` | `ink-4`, strikethrough |

Semantics are shared on purpose: green means "can read this" in both the
story and the grid. That lets the demo say "every word uses only green units".

### Data visualization (eval charts)

- Nepali series: `primary` `#1D6FE8`
- English series: `#996300` (amber ink)
- Target / threshold lines: `ink-3`, 1px dashed
- Gridlines: `line`. Axis text: `ink-3`, Plex Sans 14px
- Never more than 2 series colors on one chart. Label series directly, no legend box when avoidable.

---

## 3. Typography

All fonts from Google Fonts. Load only the weights listed.

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Andika:wght@400;700&family=Baloo+2:wght@500;600;700&family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans+Devanagari:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet">
```

| Role | Family | Why |
|---|---|---|
| `font-story-ne` | **Baloo 2** | Rounded, friendly, clean conjuncts at large sizes. Covers Devanagari + Latin |
| `font-story-en` | **Andika** | Designed for beginning readers: single-storey **a** and **g**, distinct I/l/1. Matches how children are taught to write |
| `font-ui` | **IBM Plex Sans**, **IBM Plex Sans Devanagari** | Same design family across both scripts, so the teacher grid looks consistent in Nepali and English |
| `font-mono` | **IBM Plex Mono** | Verifier log, unit signatures, eval numbers |

Never use Inter, Roboto, Poppins, Montserrat or system-ui as a display font.

### Child scale

| Token | Size / line-height | Weight | Use |
|---|---|---|---|
| `story-xl` | 48px / 1.8 | 500 (Baloo) / 400 (Andika) | Story text, tablet+ |
| `story-lg` | 40px / 1.8 | same | Story text, phone landscape |
| `story-md` | 32px / 1.75 | same | Story text, phone portrait. **Floor — never smaller** |
| `child-title` | 28px / 1.3 | 600 | Learner name, "Let's read!" |
| `child-label` | 20px / 1.4 | 600 | Button labels |

Story text rules:
- `word-spacing: 0.3em`. Children need visible word boundaries.
- Max 4 sentences visible at once; max line length 28 characters for Nepali, 32 for English.
- Left-aligned. Never justified, never centered for multi-line text.
- Each word is a `WordToken` (§6), not raw text.

### Adult scale

| Token | Size / line-height | Weight | Use |
|---|---|---|---|
| `display` | 32px / 1.2 | 600 | Page title (one per page) |
| `h2` | 20px / 1.3 | 600 | Section heading |
| `h3` | 18px / 1.4 | 600 | Card heading |
| `lead` | 18px / 1.6 | 400 | Intro paragraph under a page title (landing hero) |
| `body` | 16px / 1.55 | 400 | Default text |
| `small` | 14px / 1.5 | 400 | Table cells, secondary |
| `caption` | 14px / 1.4 | 500 | Labels, axis, metadata. `ink-3` |
| `mono` | 14px / 1.6 | 400 | Logs, signatures |
| `stat` | 28px / 1.1 | 500, mono, `tabular-nums` | KPI numbers |

**Floor: no adult text below 14px** (`small`, `caption`, `mono`, chart axes). Size alone never carries hierarchy at the bottom of the scale: use `ink-3` and weight.

Use `font-variant-numeric: tabular-nums` on every number in a table, chart or stat.
Max weight is 600 (Baloo `700` allowed only for the child title). No letter-spacing tweaks.

---

## 4. Space, radius, elevation, motion

**Spacing:** 4px base. Allowed steps: 4, 8, 12, 16, 24, 32, 48, 64.
- Adult: 16px card padding, 24px between cards, 32px page gutter (16px on phone).
- Child: 24px minimum padding, 32px between story and controls.

**Radius:**

| Token | Value | Use |
|---|---|---|
| `radius-sm` | 4px | UnitChip in dense grids, badges, inputs |
| `radius-md` | 8px | **Default** for adult: cards, buttons, panels, popovers |
| `radius-lg` | 16px | Child surface only: story card, child buttons, illustration frame |
| `radius-xl` | 28px | Child surface only: learner tiles, big chunky buttons |
| `radius-full` | 9999px | Record button, avatar |

**Elevation.** Depth comes from borders and surface steps (`paper` → `card`), not shadows.
- Level 0: `paper`, no border
- Level 1: `card` + 1px `line` border. No shadow. (Most things.)
- Level 2: floating only (popover, dialog, toast): `card` + 1px `line` +
  `box-shadow: 0 1px 2px rgb(30 42 74 / .06), 0 8px 24px rgb(30 42 74 / .10)`

**Focus:** `outline: 2px solid var(--primary); outline-offset: 2px`. Always visible on keyboard focus.

**Motion.** Motion carries meaning only.
- Color/state change: 150ms `ease-out`
- WordToken outcome reveal: 200ms underline colour fade (from transparent)
- Mastery change in grid: one 400ms scale pulse (1 → 1.08 → 1), then settle
- Record button while listening: slow 1.6s ring pulse, outward only (the ring grows from the button and fades, then starts again; it never shrinks back)
- Record button inviting the child's turn (after "Read to me" finishes, with the spoken "your turn,
  press the mic" line): the same 1.6s ring pulse on the idle mic, until it is tapped or the story changes
- Record button while the reading is checked (the mic stops by itself when the child stops reading):
  the mic icon greyed out and disabled (`ink-4` fill), no spinner or other icon
- Finishing well ("Great reading!", "Well done!", done for today): the one-shot `Celebration` (§6.21).
- No page transitions, parallax, hover lifts, or entrance animations.
- `prefers-reduced-motion: reduce` → all durations 0, pulse becomes a static ring.

**Touch targets:** adult 40px minimum. Child: **76px** (about 2×2 cm) for core actions (Back, Next, the mic,
home tiles, answer tiles, help-card buttons, the Today button), **64px** minimum for everything else,
including story words (via padding). No small close buttons on the child surface.

**Sound.** Like motion, sound carries meaning only (`frontend/src/sound.ts`, synthesised, no files).
- Short (< 0.5 s), soft, warm tones: pop (tap), click (record start/stop), chime (reading scored,
  retry right), sparkle (new letters), plop (hop to the next stone), a 4-note tune (river crossed).
- **`cheer`, the one longer effect (~1 s)**: Athena's signature "you did it" sound. A soft rising bell
  arpeggio (G5 C6 E6 G6) ending on a held, slowly fading C7 shimmer; quieter than the river tune.
  Always the same motif, so a child learns it. Only with the `Celebration` (§6.21): a "great" reading,
  a solved maths problem, done for today. No crowd, no cheering voices.
- **Jingles** (the Lyria `story_done` and `cat` files in `/music`, made once by `scripts/make_music.py`)
  are decoded ahead of time (preloaded when the screen opens) and played through Web Audio with a short
  fade-in, so they start on time without a click. The story jingle starts the moment the spoken praise
  ends (not on a timer), ducks to a low level under any spoken line that follows, and fades out at once
  when the microphone opens.
- **Never a "wrong" sound.** A miss is silent, exactly like the visuals.
- **Silent while the microphone records** (the effect would be recorded and confuse speech-to-text).
- A mute toggle for parents and classrooms, remembered on the device. Spoken praise and word audio are
  not effects and are not muted by it.
- **Every tap on the child surface makes a sound**, on press (not release), with the press-down visual.
  `pop` to choose (tiles, answers, letters, words), `tock` (softer, lower) to go back, forward or home.
  A wrong answer taps exactly like a right one; only success adds a result sound. Repeat taps on one
  control within 80 ms sound once; disabled controls are silent. A 10 ms vibration where supported.
  Handled once for the whole child surface by `useTapSounds` (§6.10). Adult pages stay silent.

---

## 5. Tailwind v4 tokens

Put this in `frontend/src/styles/theme.css`. Screens use these tokens only:
no raw hex, no arbitrary values like `p-[13px]`.

```css
@import "tailwindcss";

@theme {
  --color-paper: #EAF6FF;
  --color-paper-sunken: #D9EDFB;
  --color-card: #FFFFFF;
  --color-line: #CFE3F2;
  --color-line-strong: #8FB4D0;
  --color-ink: #1E2A4A;
  --color-ink-2: #3A4A6B;
  --color-ink-3: #55658A;
  --color-ink-4: #9AA8C2;

  --color-primary: #1D6FE8;
  --color-primary-hover: #1558BD;
  --color-primary-soft: #D9E8FF;
  --color-on-primary: #FFFFFF;
  --color-crimson: #C8102E;

  /* Child accents: decoration on the child surface (avatars, tiles, button edges). Meaning-free. */
  --color-sun: #FFC800;
  --color-sun-edge: #D19F00;
  --color-sun-soft: #FFF3BF;
  --color-coral: #FF5A5F;
  --color-coral-edge: #D13B40;
  --color-coral-soft: #FFE3E3;
  --color-leaf: #3DBB4F;
  --color-leaf-edge: #2A9239;
  --color-leaf-soft: #DDF6E0;
  --color-sky: #38A8FF;
  --color-sky-edge: #1C86D6;
  --color-sky-soft: #D6EEFF;
  --color-on-sun: #4A3600;
  /* §2 medal: done quest stops only */
  --color-gold: #F2B705;
  --color-gold-edge: #B07A00;
  --color-gold-soft: #FFF1C2;

  --color-correct: #268A3B;
  --color-correct-soft: #DDF6E0;
  --color-substituted: #996300;
  --color-substituted-soft: #FFF1B8;
  --color-omitted: #C62828;
  --color-omitted-soft: #FFE1E1;
  --color-selfcorrected: #0A7F8F;
  --color-selfcorrected-soft: #D6F3F7;
  --color-inserted: #7041D0;
  --color-inserted-soft: #ECE4FB;

  --font-story-ne: "Baloo 2", "IBM Plex Sans Devanagari", sans-serif;
  --font-story-en: "Andika", "IBM Plex Sans", sans-serif;
  --font-ui: "IBM Plex Sans", "IBM Plex Sans Devanagari", sans-serif;
  --font-mono: "IBM Plex Mono", "IBM Plex Sans Devanagari", ui-monospace, monospace;

  --radius-sm: 4px;
  --radius-md: 8px;
  --radius-lg: 20px;
  --radius-xl: 28px;

  --shadow-float: 0 1px 2px rgb(30 42 74 / .06), 0 8px 24px rgb(30 42 74 / .10);

  --ease-out: cubic-bezier(.2, .8, .2, 1);

  --container-story: 720px;  /* max-w-story; pair with box-content so padding sits outside */
}

@utility story-spacing { word-spacing: 0.3em; }

html { background: var(--color-paper); color: var(--color-ink); font-family: var(--font-ui); }
:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0s !important; transition-duration: 0s !important; }
}
```

---

## 6. Signature components

These are what make Athena look designed. Build them first on a
`/styleguide` route with dummy data, then compose screens only from them plus
shadcn/ui primitives (Button, Dialog, Tabs, Tooltip, Table) restyled to these tokens.

### 6.1 `WordToken`

One word of story text.

```ts
{ text: string; lang: "ne" | "en"; outcome: "pending" | "correct" | "substituted"
  | "omitted" | "self_corrected"; active?: boolean; onTap?: () => void }
```

- Font: `font-story-ne` or `font-story-en` by `lang`; size inherits from story scale.
- `pending`: `ink` text, no decoration.
- `active` (word the child should read now, optional): `primary-soft` background, `radius-sm`, 2px horizontal padding. Only one active word at a time.
- Outcomes: exactly per §2 outcome table, including the shape. Underline offset 6px so it clears Devanagari descenders and lower matras (ु ू ृ).
- Tap → plays TTS for that word (when TTS exists). Tap target ≥ 64px tall via padding, not font size.
- `look="tile"` (games where tapping a word **is** the task, e.g. teach the buddy): each word is a
  chunky button so the child sees what to tap. `card` fill, 2px `line-strong` border with a
  `border-b-4` edge, `radius-lg`, `min-h-tap`; pressed = `translate-y-1` + `border-b-2`. Words sit in
  a wrapping row with a gap, not story spacing. The outcome shape still shows inside the tile; `active`
  (being read aloud) = `primary-soft` fill + `primary` border. Without `onTap` (round over) the tile
  goes flat: no edge, `line` border. In the reading story (`StoryCard`) words stay plain text.
- Reveal animation: 200ms underline colour fade. `pending` keeps a transparent underline so the colour can transition.

### 6.2 `UnitChip`

One orthographic unit (akshara, matra, conjunct, or English grapheme).

```ts
{ unit: string; state: "mastered" | "practicing" | "unseen" | "excluded";
  size: "sm" | "lg"; changed?: "promoted" | "demoted" }
```

- `sm`: 36×36px, `radius-sm`, glyph 18px `font-ui`. For the adult grid.
- `lg`: 64×64px, `radius-lg`, glyph 32px `font-story-ne`. For the child screen.
- Matras are shown on the dotted circle placeholder: `◌ा`, `◌ि`, `◌ं`.
- State styling per §2 mastery table.
- `changed`: one pulse (§4), plus a 12px ↑ (correct ink) or ↓ (omitted ink) badge at top-right for the rest of the session.
- Tooltip (adult only): `seen 7 · streak 2 · updated 2m ago` in `caption` mono.

### 6.3 `MasteryGrid`

The learner's mastery set, **laid out the way Nepali children see it on the
classroom wall** (varnamala). Not a generic heatmap.

**Nepali** — rows, in this order, each labelled in `caption`:

```
स्वर (vowels)   अ आ इ ई उ ऊ ऋ ए ऐ ओ औ
क-वर्ग          क ख ग घ ङ
च-वर्ग          च छ ज झ ञ
ट-वर्ग          ट ठ ड ढ ण
त-वर्ग          त थ द ध न
प-वर्ग          प फ ब भ म
अन्तस्थ          य र ल व
ऊष्म            श ष स ह
संयुक्त          क्ष त्र ज्ञ  (+ any other conjuncts the learner has met)
मात्रा           ◌ा ◌ि ◌ी ◌ु ◌ू ◌ृ ◌े ◌ै ◌ो ◌ौ ◌ं ◌ँ ◌ः
```

Consonant rows sit on a 5-column grid so the vargas line up vertically, like the wall chart.

**English** — rows follow the synthetic-phonics sequence:

```
Set 1   s a t p i n
Set 2   m d g o c k
Set 3   ck e u r h b f l
Set 4   ff ll ss j v w x y z qu
Digraphs   sh ch th ng
Vowel teams   ai ee igh oa oo ar or ur ow oi ear
Tricky words   the said one was ... (UnitChip with a small ♥ marker)
```

- Header strip: learner avatar + name, a summary in mono (`31 / 33 consonants`, `9 / 13 matras`, `2 / 3 conjuncts`), and a legend showing all four states with their shapes.
- `sm` chips in adult views, `lg` chips (vowels + consonants only) on the child screen.
- Must print legibly in grayscale.

### 6.4 `VerifierLog`

The demo's money shot: "model proposes, code decides". It should look like an
instrument readout, not a chat transcript.

```ts
{ attempts: { n: number; text: string; violations: { word: string; unit: string; index: number }[];
  ms: number; model: string }[]; outcome: "verified" | "template_fallback" }
```

- Container: `paper-sunken`, 1px `line`, `radius-md`, `font-mono` 14px.
- One block per attempt, joined by a vertical 1px `line` timeline with a 10px node per attempt:
  - Node: hollow `omitted` ring if violations > 0, filled `correct` dot if 0.
  - Header line: `attempt 1 · gemini-3-flash · 1,240 ms · 3 violations` (`ink-3`, the count in `omitted` ink).
  - Story text in mono with violating words shown as `omitted` ink + strikethrough + `omitted-soft` background, and the offending unit in a superscript chip, e.g. `क्ष ✗`.
- Final line: `✓ 0 violations shipped` in `correct` ink, 600 weight, or `↺ template fallback` in `substituted` ink.
- Attempts reveal one by one (150ms stagger) only on first render.

### 6.5 `StoryCard`

The child's page.

- `card` surface, `radius-lg`, 1px `line`, max-width 720px, centered.
- Illustration on top: 4:3, `radius-lg` top corners, `paper-sunken` placeholder while loading with the red panda thinking (§6.27; no spinner, no skeleton shimmer).
- Story text below in `WordToken`s, 32px padding.
- No picture (a grown-up turned story pictures off, or drawing failed): no illustration box and no placeholder; the text starts at the top (64px top padding, clear of the badge).
- Bottom bar: one **record button** (96px circle, `primary`, mic icon, `radius-full`) centered, with "Next" (`child-label`) on the right only after reading. Nothing else.
- Language badge top-left (`ने` / `EN`, `caption`, `paper-sunken` pill).

**Full page (`fit`, the story screen).** The reading screen never scrolls. The picture runs edge to
edge on top (`object-contain` on `paper`, so the whole picture shows) and takes whatever the text
leaves, never less than a 112px strip. The text sits below on a `card` sheet (`radius-xl` top
corners, 2px `line` top border) in a `max-w-story` column; the bar (Read to me | mic | Next) is
pinned at the sheet's bottom. Only when the picture is at its smallest does the text scroll, and
then it follows the word being read, so the child never scrolls. Back and the language badge float
top-left over the picture as round `card` buttons; a round ⓘ top-right opens the grown-ups' sheet
(English translation, how the story was made). Praise floats over the picture for 4 s (`sun-soft`
pill), then gives the picture back. After the first reading, Next is a `primary` button and leads
through the questions (§6.17), one per screen, to the result screen: praise, `LevelUpCard`,
`StageBadge`, the letters that changed, and a pinned bar with "Read it again" (`sky-soft`, ↺) and
one way on (today's path or "Another story"); the result's middle scrolls if many letters changed.
With no picture (off or failed), the picture area is gone, not left blank: the `card` sheet fills
the screen from below the floating top row (`tap-core` top padding, square corners), and praise
sits at the top of the sheet instead of over the picture.

**A book, not a scroll (§6.25).** The story text never scrolls: it is split into pages that fit
(`BookPages`), whole sentences per page. Wide screens (≥768px and landscape: tablets on their side,
laptops) open the book: the picture is the left page and stays while pages turn; the text is the
right page (`card`, a 2px `line` fold on its left edge), with the bar at its foot. On the
half-width page the text goes one size down (`story-md`, `story-lg` from `lg`). Phones and
portrait tablets keep the picture on top and the text below, its height capped at two thirds of
the screen; the picture takes the rest. Short stories are one page and look as before.

### 6.6 `RiverCrossing`

Progress for the card check (placement game): the child's favourite animal crosses a river.

- Inline SVG, full width, 16:5. Near bank left, far bank right: `leaf-soft` with `leaf` grass tufts.
  Water between: `sky-soft` with 2–3 `sky` wave lines.
- One stepping stone per round, evenly spaced. **Shape + colour** per state: passed = `leaf` stone
  with a white ✓; current = `sun` stone, slightly larger; ahead = `card` stone with `line-strong` edge.
- The animal (its cached word picture, round, white ring) stands on the current stone and hops to
  the next with a 400 ms ease-out arc. On the far bank at the end, with a `sun` flag.
- Reduced motion: no hop, it just appears on the new stone.
- Accessible: `role="img"` with "Round 3 of 6" label.

### 6.7 `StageBadge`

The child's reading level in one language, **Level 1–10** (athena/stages.py): ten equal steps
of the teaching order mastered (level 2 at 10%, …, level 10 at 90%).

```ts
{ stage: StageOut; lang: "ne" | "en"; variant?: "full" | "compact" }
```

- `LevelNumber`: the number in a round `leaf` badge, `on-primary` text, `tabular-nums`
  (20px compact, 40px full).
- `compact`: "Level 4" text (`caption` adult, `small` child), `card` pill, `line` border. Used on
  learner tiles and lists.
- `full`: "Level" in `child-label` + the 40px number badge (the number once, never twice), then
  a progress bar to the next level:
  `line` track, `leaf` fill, `radius-full`, 12px tall. Under it the text label
  "3 more letters to Level 5" ("sounds" in English). Level 10 runs on to every letter:
  "2 more letters to learn them all", then "All letters learned". The text label means the bar
  never carries meaning by colour alone.
- Accessible: `role="img"`, label "Reading level 4 of 10, 30 of 69 letters".
- Not the story size: stories still adapt through the 1–3 story-size band, shown to grown-ups
  as "story size 2 of 3".

### 6.8 `LevelUpCard`

Shown once on the result screen when a reading moved the child forward. The card itself is calm and
still; the one cheer is the `Celebration` (§6.21) that plays with "Great reading!".

- `sun-soft` card, `radius-lg`, `sun-edge` 1px border, icon (32px) + one line in `child-label`.
- Lines, any that apply: "You reached Level 5!" (level up, `LevelNumber`); "Bigger stories now!"
  (story size up, `BookOpen`); "New letters learned" followed by `lg` `UnitChip`s (mastered).
- Adds no sound of its own: the `Celebration`'s `cheer` and the `story_done` jingle mark the moment.

### 6.9 `StoryWait`

What the child sees while a story is written live (a tile that was not prepared). Shown only
if the story takes longer than 400 ms, so a prepared story never flashes it.

```ts
{ lang: "ne" | "en"; choice?: ChoiceOut; units: UnitOut[] }
```

- `card`, `radius-lg`, 1px `line`, max-width 720px, centered text.
- Top: the picked tile's picture (160px, `radius-lg`), one honest line in the story's font and
  `child-label`: "Writing your story: The lost goat…" / "कथा लेख्दै: हराएको खसी…" (no tile:
  "Writing your story…"), then the quiet `DotLoader`. No fake progress steps.
- Below a `line` divider: "Warm up! Tap a sound to hear it." and up to 4 `lg` `UnitChip`s as
  buttons: the units being practised, then the newest mastered. A tap plays the letter's
  example audio ("t for tent") and pulses the tile once (§4). No score, no wrong state, no
  effect on mastery. Tiles whose audio fails are dropped.
- The story replaces it as soon as it arrives; any letter sound playing stops.

### 6.10 Tap sounds (`useTapSounds`)

One listener on the document while a child route is open (`frontend/src/hooks/useTapSounds.ts`), so no
control can forget its sound. Pointer down on any enabled `button`, `a[href]` or `[data-tap]` plays `pop`;
a control with a lucide arrow icon (Back, Next) or `data-tap="nav"` plays `tock`; `data-tap="none"` opts out
(the microphone, which has its own start/stop click). `data-tap="choose"` forces `pop` on an arrow button.
Throttle, haptics and silence while the mic is open live in `tap()` (`sound.ts`).

### 6.11 Spoken instructions (`SpeakButton`, `useSayOnShow`)

Every child instruction is spoken (voice first, picture second, text third), because most
children under 6 can't read the screen. Lines come only from `athena/phrases.py`, and each is the
exact text on screen (a test checks). `useSayOnShow(url…)` speaks when a screen or step appears and
stops when it goes; one voice at a time; never while the mic is open; not muted by the sounds toggle.
`SpeakButton` (64px, `sky-soft`, `Volume2`, 76px as `core`) sits next to the line to hear it again,
which is also the way in when a browser blocks sound before the first tap.

### 6.12 `TodayPath` and `StepDots`

The child's one primary action on their home: today's reading as a three-stop path, warm-up →
story → one game (code picks the game, rotating through the ones the parent left on). A big
`primary` tile with "Today's reading!" and the `StepDots`; done = `leaf` fill with a tick,
now = card with a `sun` ring, ahead = dashed outline (shape, not colour alone). Tapping it goes to
the next stop. Each step opened from the path ends with `TodayNext` (dots + "Next") instead of
looping into more of the same. Progress is per child per day on the device (`frontend/src/today.ts`).
On the home it now lives under the current quest stop (§6.14); free play is on the Play screen.

### 6.13 Done for today (`DoneScreen`)

The calm end of a round (peak-end), one screen, four blocks: the child's picture; "Great reading
today!" (spoken) with a `SpeakButton`; this week's `WeekDays` (`lg`) with "You read on N days this
week!"; words read, and new letters as `lg` `UnitChip`s when there are any. No `StepDots` here (the
round is done, and one row of ticks is enough). No teaser for tomorrow: never promise a story the
planner may not make. Never a streak or "you'll lose it". Two ways on, both the child's choice:
"Read more" (`primary`) and Home. No autoplay into more. "Read more" stays in the round's language
(only the game rotates); a child learning both gets the other language the next day.

### 6.14 Quest path (`QuestPath`, `QuestScenery`): the child's home

The child home is one screen that never scrolls. The quest map fills the whole screen, edge to edge
(the sky runs under the top of the phone, the fields reach the bottom), and is the only thing that
scrolls. Over it floats one `card` top bar (`radius-xl`, 2px `line` border, `shadow-float`): the
child's picture, name and minutes bar, a round `sky` gamepad button (76px, icon only, "Play" for
screen readers) on the right that leads to the Play screen with every free-play activity, and (both
languages) the नेपाली | English switch. The map leaves room for the bar at its top and opens with the
child's stop centred in the part below the bar (switching language re-centres). On wide screens the
scenery spans the full width while the path stays in a `max-w-story` column. `WeekDays` is not on the child home (it belongs to the done screen and
the parent).

The path climbs from the bottom (`athena/quest.py`, `GET /api/learners/{id}/quest/{lang}`):
"Basecamp" (बेस क्याम्प), always the first stop (the letter levels known at placement, when placed
above level 1), then each letter level still to learn (holding its letters), "Bigger stories" (story size 2 and 3, alongside the letters, never
blocking), then "Faster reading" (words a minute, Nepali 20/30/45). Stops are 96px round buttons on
a winding trail of 12px dots (five per 96px gap, so levels have room) (`gold` behind the child, `line-strong` ahead). By shape and icon:
- done = gold medal (§2 Medal): `gold` fill, `gold-edge` bottom edge, `gold-soft` inner rim, tick;
- current = 144px disc filled with the child's own picture, `primary` edge, `sun` ring, a slow
  breathe (`quest-pulse`) and a `coral` play badge (a book badge on the other language's path).
  Tapping it starts today's reading (next step), another round once today is done, or a story on
  the other language's path. Under it, today's three steps as small pips in a `card` pill (done = `gold` + tick, next = `sun` ring, ahead = outline);
- open (bigger stories not reached yet, behind the child) = card with a `primary` icon;
- locked = `paper-sunken` + lucide `Lock` (a tap says "Finish this one first!" and gives a small
  `quest-shake`).
Letter levels show no "Level N" text (screen readers still hear it); "Basecamp", "Bigger
stories" and "Faster reading" show as small `card` pills under their stop. A done stop opens a sheet
of its letters (tap to hear).

`QuestScenery` is the world behind the path: a cartoon meadow seen from above at an isometric
angle, drawn in code (flat inline SVG, tokens only, no gradients, no text). Few things, far apart:
the levels hold the eye, the world only frames them. Three pattern tiles of different sizes overlap
so the repeat is hard to see: faint `leaf` diamond ground patches and a grass tuft (400 x 420); one
round tree, one pine and a `sky-soft` pond (600 x 900, at 60%); and five Nepali homes, one at a time
near the sides (720 x 2100, at 70%; a phone sees three per tile). The homes are isometric and lit
from the left (shade face under a 14% `ink` wash): a Newari townhouse (three storeys of `coral-edge`
brick, dark `on-sun` wooden windows, the middle row wide, a tiled gable roof); a hill house (`coral`
red-ochre below, white above, grey slate gable); a Terai hut (`sun-soft` mud walls, deep `sun`
thatch); a Sherpa stone house (stone courses, a `sky` tin roof, bright window frames, a prayer-flag
pole); a modern concrete house (painted walls, flat roof with rebar for the next storey, a water
tank). It repeats in both directions, so it fills the map at any width and scrolls
with the path. Sparse and muted (objects at 60%), so the stops hold the eye. No road under the trail.
Where the path is going: the Himalaya across the full width of the map's top (`Himalaya`, just below
the floating bar, sky behind the bar). Three great peaks in front and four paler ones behind (45%),
each lit from the left: a sunlit face (`line`) and a shadow face (`line-strong`) split by the ridge,
shoulders so no peak is a plain triangle, `card` snow with a jagged snowline (`paper-sunken` in the
shade), faint rock creases, an `ink-4` outline; `leaf-soft` foothills meet the meadow. viewBox 1200 x
400, cropped at the sides on a phone (the tallest peak stays in view), as tall as `max(360px, 33.34vw)`
so no peak is cut on a wide screen. The path ends at its foot (`Summit`, joined to the last stop by
two trail dots): a small white stupa with a `sun` spire under a string of prayer flags.

### 6.15 `WeekDays`

The days a child read this week, Sunday to Saturday (Nepal's week). Read = `leaf` fill with a tick;
today = a `sun` ring; other days = outline. Counts up and starts fresh each week: never a streak, never
"lost". From the server's reading times (`learner.read_at`), so every device agrees. `lg` on the done
screen with "You read on N days this week!", `sm` in the parent plan card (not on the child home).

### 6.16 Parent: `GrowthCard`, `PlanCard`, `AskYourChild`

The top of the parent view, before the details (UX_AUDIT §8.3). Adult surface: `radius-md`, 1px
borders, mono tabular numbers.
- `GrowthCard`: since the letter game, letters known, reading level and words a minute as
  "start → now" tiles; a single `primary` line of the level by day (one series, DESIGN §2 dataviz);
  speed against a guide (Nepali 45 a minute by grade 3, English 60), always labelled "a guide, not a test".
  Computed in code from what each reading changed (`athena/growth.py`).
- `PlanCard`: days a week (3-7) and a usual time (four presets, or "Own time": a `type="time"`
  field, mono tabular), the week strip ("N of M planned days"), and the reminder, a weekly event on
  Nepal's Sunday-Friday week. Signed in with Google: "Add to Google Calendar" writes it straight in
  (browser-side token, `calendar.events` scope, asked on the tap; stable event id, so re-adding after
  a plan change updates it), with "Calendar file (.ics)" beside it. Otherwise "Add to your phone
  calendar" (`/plan.ics`). Added = `CalendarCheck` icon + "Added" text, never colour alone.
- `AskYourChild`: one question about the latest story, built in code from its title.

### 6.17 `QuestionCard` (did they understand?)

After the first reading of a story (UX_AUDIT §8.5, `athena/questions.py`). Child surface.
- Layout: one `card` (`radius-lg`, 2px `line`, 4px bottom edge). The story's picture on top as a
  `paper-sunken` band (160px, 224px from `md`, `object-contain`) to help the child remember; none when
  pictures are off. Below, the buddy asks: its picture (64px, 80px from `md`, round, 4px `sun` ring)
  beside a `sun-soft` speech bubble (`radius-lg`) holding "What happened in the story?" (`body`,
  `on-sun`) and the question (`child-title`), with a core `SpeakButton` on the right. Below `sm` the bubble takes its own full-width row under
  the buddy and the speaker.
- The buddy speaks the question on show (`useSayOnShow`); the question text is for the grown-up
  beside them, never needed by the child.
- Three option tiles in one row (a third of the card each, never under the 76px core target at
  360px): `card`, 2px `line-strong` border with a 4px bottom edge, `lg` radius, the word in
  `story-md` (it is a word the child reads). Words only, never a picture on a tile: a picture of
  one option gives the answer away or misleads (a ball for "what did Leo test?"). Tap sound on every tap,
  from the shared tap listener only (the card plays no `pop` of its own, or it sounds twice).
- Right: the tile gets a `correct` border and `correct-soft` fill plus a check icon and the word "Yes!"/"हो!", `chime`,
  and the buddy's `Celebration` (§6.21); then
  the next question. Wrong: that tile gets a cross icon and dims (shape, not colour alone); the buddy
  says "Let's look back together" and the story sentence with the answer is shown in a `sun-soft`
  box with a `sun-edge` left bar; the child taps again. Only the first tap counts.
- Small dots for "question 1 of N", centred above the buddy, only when there is more than one question
  (done: `leaf` filled with a check; now: `sun` ring; ahead: dashed outline). No score is shown to the child.
- Shown only for stories (not letters or word lists); no questions → nothing is shown.

### 6.18 `FriendsInput` and `ProfileSettings` (best friends, the child's answers)

- `FriendsInput`: up to 3 friend rows, each a 1px `line` fieldset ("Friend N") with two name boxes
  (Nepali in `font-story-ne`, English in `font-story-en`; `line-strong` 2px border, `primary` on
  focus) and optional Boy/Girl chips (chosen: `primary-soft` + check icon; tap again to clear).
  A wrong-script name gets an `omitted` border plus a cross icon and a sentence saying which box,
  never colour alone. "Add a friend" is a dashed `line-strong` button while fewer than 3. Sizes:
  `child` (onboarding: 56px boxes, `tap-core` buttons, `child-label`) and `adult` (40px, `body`).
- English first, Nepali filled in (`useNepaliName`, also the onboarding name step): the English
  box comes first; ~0.5s after typing stops (or on leaving the box) the Nepali box is filled with
  a suggested Devanagari spelling (`/api/name/nepali`). While waiting, `ink-3` `small` text
  "नेपालीमा लेख्दै… · Writing in Nepali…"; under a filled box, "Filled in for you, fix it if
  needed". The suggestion never replaces a Nepali name the grown-up typed or changed; no
  suggestion (offline, model down) leaves the box empty to type, with no error shown.
- Onboarding step "Who are your best friends?" after "What do you love doing?": one empty row,
  Skip + Next (Next disabled while a box is wrong).
- Onboarding speaks one language: a नेपाली | English `UiLangSwitch` sits at the right of the
  back + progress row (it starts on the language chosen on the landing page). The buddy's
  question, tiles, buttons, grown-up notes, the name note, `FriendsInput` and the buddy's voice
  all follow it. Switching mid-step replays the question in the new language. Devanagari text
  takes `font-story-ne`. Both name boxes stay (stories need both scripts).
- `ProfileSettings` (Parent, adult surface, above `ContentControls`): a row of small chips per
  onboarding answer (gender, age, languages, animal, food, activity, setting; the animal is also the reading buddy), saved on tap
  with a check on the chosen one; name boxes and `FriendsInput` saved with one Save button, then
  "Saved" (check) or "Could not save" (cross).

### 6.19 `ClapIcon` (Clap the word)

- Phosphor's `hands-clapping` (regular, MIT; lucide has no clap glyph, §8), `currentColor`, for
  the Play tile, the TodayPath game stop, the done card, and the big `coral` clap button (88px).
- Each press of the clap button replays one clap (280ms): the hands tilt open and squeeze shut
  with a small overshoot, and the three motion lines pop. It confirms the tap, so it is meaning, not decoration (§4).
- Tap markers: one 👏 emoji (`child-title` size) per tap, each with one `chip-pulse` as it appears.
  Count by shape, never colour alone. This is the one emoji allowed in the UI (§8).
- First-word demo: the narrator's word, slowed to 0.8× (pitch kept), once whole and then part by
  part with a 450ms pause between ("sunsets … sun · sets"). Parts are cut at the quiet dip between
  vowels (`beatTiming.ts`). A `TapFinger` (56px, Phosphor `hand-pointing`: `ink` outline, solid
  `card` hand) taps the clap button on each part's vowel, timed from the audio's own position, so
  it stays in step with the voice. Each press holds the button down, claps the hands, lights the
  part, adds a 👏, and pops. The finger rests just below the button and is gone when the child's
  turn starts. Tap: 350ms, the press at 40%.
- Layout: full page, like the child home. The game card fills the screen under the back arrow;
  from `md` the picture, word (`story-xl`) and clap button (224px) grow.
- Words: "Tap the clap icon once for each part of the word." / "शब्दको हरेक टुक्रामा तालीको चित्र एक पटक
  थिच्नुस्।" (spoken in the intro too, with "Watch!").
- Reduced motion: no squeeze or pop; the icon just sits still; the demo finger jumps to the button and back.

### 6.20 `SwitchReaders` (change reader, on the grown-up gate)

- Replaces the lock icon on the grown-up gate before "Who's reading?" in switch mode (the child
  tapped their picture on the child home). The grown-up gate is never remembered for a time: once
  answered, grown-up pages stay open only until a child's screen shows; the next way in from a
  child's screen asks again (user 2026-11-30).
- Left: the child reading now (last child on this device), avatar (80px, accent ring) on a 112px
  `paper-sunken` tile, `radius-lg`, tilted −6°. Middle: a dashed `line-strong` arc (3px, 8/8 dashes)
  with a 32px `card` circle holding a 16px lock. Right: the same tile tilted +6° with who could read
  next: one sibling's avatar, up to three overlapping 48px avatars, or a dashed `line-strong` "+"
  circle when there is no other child yet.
- Below `sm` (phone): 96px tiles, 64px avatars (40px when overlapping), a 56px arc, so it fits the
  gate card at 360px.
- Static: it is decoration (§4), `aria-hidden`; the gate's heading and question carry the meaning.
  Until the learners load, or when this device has no last child, the plain lock shows.

### 6.21 `Celebration` (the buddy cheers)

A short, one-shot cheer that marks finishing well or a right tap: a "Great reading!" reading (not
"good" or "try"), a solved maths problem ("Well done!"), a right answer to a story question, a caught
mistake in Teach the buddy, the right number of claps in Clap the word, and the done-for-today
screen. Never for a wrong tap, and not in the letter game, which has no right or wrong for the child. It is the reward moment
(peak-end), so it is meaning, not decoration (§4).

```ts
{ buddyPic?: string } // plays once on mount; remount with a new key to replay
```

- The child's reading buddy (their favourite animal's picture, 112px round, `card` fill, 4px `sun-edge` border
  with an 8px bottom, `shadow-float`) rises from the bottom centre, hops twice (36px), rests, and
  sinks away: 2.4s.
- At the same time 28 confetti pieces (`sun`, `coral`, `leaf`, `sky`, `primary`; small rounded bars
  and dots) fall once from the top with a little drift and spin, 1.9s, staggered up to 400ms.
- Then it is gone. Never loops, never blocks a tap (`pointer-events: none`), `aria-hidden`: the spoken
  and written praise carry the message. Its sound is `cheer` (§4), at the moment it appears; after a
  "great" reading the `story_done` jingle follows the spoken praise.
- Reduced motion: no confetti; the buddy just shows still for 2.4s and goes.

### 6.22 `Tabs` (adult)

Splits a long adult page into a few short ones (parent view, teacher view). Adult surface only.

```ts
{ tabs: { id: string; label: string; count?: number }[]; value: string; onChange: (id) => void;
  size?: 'md' | 'sm'; label: string } // label = aria-label of the tablist
```

- `md` (page sections): a row of `body` buttons on a 1px `line` bottom rule, 40px min height,
  16px side padding. Selected: `ink` text, weight 600 and a 2px `primary` bar under it; others
  `ink-2`, weight 400, no bar. Selection differs by bar + weight, never colour alone. On a phone the
  row scrolls sideways; it never wraps. An optional `count` shows after the label in mono `ink-3`.
- `sm` (language switch inside a tab): a segmented control on `paper-sunken`, `radius-md`, 4px
  inset. Selected segment: `card` fill + 1px `line-strong` border + weight 600; others no fill and
  no border. Hidden when there is only one option (a one-language child sees no switch).
- `role="tablist"` / `role="tab"` / `aria-selected`; ←/→ move between tabs, Home/End jump to the
  ends. The selected tab is the only one in the tab order. No animation beyond the 150ms colour change.

### 6.23 `Stat` (adult)

One number with its label: `card`, 1px `line`, `radius-md`, 16px padding; `caption` label in
`ink-3`, value in `stat` (mono, `tabular-nums`). An optional `hint` line (`small`, `ink-3`) under the
value. Laid out 2 across on a phone, up to 4 across from `md`.


### 6.24 Parent charts: `DayBars` and `SpeedChart`

Both sit in the parent view's Progress tab (§7) and follow §2 dataviz: one `primary` series,
`line` gridlines, `ink-3` axis text 14px, numbers in mono `tabular-nums`.
- `DayBars`: stories per day for the last 7 days, today on the right. Each bar has its count over it
  and its day letter under it (Nepali or English day names, by the UI language); today's letter is
  `ink` and weight 600. A day with no story is a flat `line-strong` outline, not a missing bar.
  Heights scale to the week's busiest day. No axis is needed.
- `SpeedChart`: words correct a minute, one point per reading day (the day's median, from
  `/growth` `timeline[].wcpm`). A 2px line with 8px markers on a 2px `card` ring; the guide (45 Nepali,
  60 English) as a 1px dashed `ink-3` line labelled "guide"; direct labels on the first and last
  value only. A sentence above says the change in words ("went from 19 to 35 words a minute over 6
  reading days"), plus "a guide, not a test". Hover or tap: a crosshair and a `shadow-float` tooltip
  (day, words a minute, accuracy). A closed "Show as a table" gives every number. Fewer than two
  days: a one-line note instead of a chart.

---

### 6.25 `BookPages` (turning the story's pages)

The story's text as pages (§6.5), so a child never has to discover that there is more below.
- Pages are **measured**, not guessed: every line is laid out once at the real width and font, then
  whole lines fill each page until the next would overflow. Re-measured when the screen changes.
  The title starts page 1. A line taller than a page gets a page of its own (and only it scrolls).
- Under the text, one row: back (64px, `card`, ← , from page 2), page dots, next (76px, `primary`,
  → ). Dots: done = filled `leaf` with a check, now = `sun` ring, ahead = dashed outline (shape, not
  colour alone); more than 5 pages: a `leaf` bar that fills instead, so the buttons keep their size.
  Hidden when the story is one page.
- Turning: tap next/back, swipe left/right, or the arrow keys. The **whole** text page turns like
  paper (`usePageTurn`): an exact copy of the page as it looks (text, page row, reading bar) swings
  round the spine to edge-on, darkening, then the leaf's back, the picture page, settles onto the
  left page and lands exactly over the real one; the leaf's shadow passes over the new page. 750 ms.
  Each face rotates on its own (no `backface-visibility`, which some browsers ignore and then show
  the text mirrored). Back plays the same turn in reverse. Phones: the text sheet swings away round
  its left edge. Reduced motion: no animation, the page just changes. A soft `flip` sound (the
  buttons opt out of the tap pop).
- It looks like a book: the text page is `page` paper with a shadow at the spine; on wide screens
  the picture page is `page` paper too, the open book sits on its `book-cover` (12px showing round it),
  with stacked `page-edge` lines at the outer edges of both pages.
- Reading aloud (read to me, or the child with the mic) turns the page by itself when the word being
  read moves to the next page. When the last word of a page that isn't the last is reached, next
  pulses (`quest-pulse`).

### 6.26 `PictureHint` (where the grown-ups' way is, once)

The child's picture on the home bar is the only way to change reader and reach the grown-up pages
(through the gate; user decision 2026-11-30: no separate grown-ups button). So a grown-up knows:
- Once per device, the first time a child's home opens, a bubble inside the bar, right under the
  picture row and above the language switch, points up at the picture (a small triangle): "Grown-ups: tap the picture to change reader
  or open the grown-up pages." `sun-soft`, 1px `sun-edge`, `radius-md`, `small` text in the UI
  language (`bi()`), with a ✕. A tap on the bubble or the picture puts it away for good
  (localStorage, read in try/catch; storage blocked: no hint).

### 6.27 `RedPanda`: Pip (Athena's mascot for waiting and greeting)

Pip the red panda in a dhaka topi and vest, animated frame by frame by the artist (user,
2026-12-02): the frames in `frontend/public/pip/<Animation>/` (240px PNG, transparent) are joined
into one strip per animation by `scripts/make_pip_sprites.py`, cut to the square that holds Pip in
every frame, as `frontend/public/pip/sprites/<key>.webp`, and stepped through (`pip-play`,
`steps(n)`). Sizes `sm` 56px, `md` 120px, `lg` 180px.

| Mood | Animation | Where |
|---|---|---|
| thinking | Wait 1, 2 or 3 (paw at the chin), one at random | every wait on a child's screen (`PandaLoader`, with the old loader's label under it in `small` `ink-3`) |
| waving | Wave | onboarding's first screen |
| cheering | Cheer | the Done screen |
| jumping | Jump | a right answer (§6.17) |
| sleeping | Sleep (curled up) | the time-limit screen |
| neutral | SideLook | for later use |
| running | Run | for later use |

- The thinking strips are fetched when the app opens. Until a strip has loaded (and for surprise,
  which has none), a code-drawn Pip in the same palette shows instead (tokens `panda-fur`,
  `panda-shade`, `panda-cream`, `panda-dark`, `panda-line`).
- `role="img"` + `aria-label` (the label, or the mood). Reduced motion: the first frame, still.
- Grown-up pages keep the quiet 3-dot `DotLoader`: adult surfaces stay calm.

## 7. Screens (composition only)

**One interface language at a time.** Every label, hint, note and message around the reading
(onboarding, child screens, the grown-up gate, For grown-ups, parent and teacher views) is in the
interface language (`bi(ne, en)` returns one of the two), never "ने · EN" side by side. A child's
name shows in that script (`nameIn()`). Server text that comes in both languages (the profile
note, home activities, "why this story") shows the matching half. What the child reads (stories,
letters, the reading-language level badge, the English phonics rows) keeps its own language.

| Screen | Surface | Composed from |
|---|---|---|
| Learner pick | Child | Avatar tiles (`lg` radius, 120px), name in `child-title`, `compact` `StageBadge` per language |
| Child home | Child | The quest map (§6.14) under a floating bar: the child's picture (a small ⇄ badge: changes reader through the grown-up gate), name, today's minutes, Play; `PictureHint` (§6.26) once |
| Story / read | Child | One screen, never scrolls: full-page `StoryCard` (`fit`, §6.5) as a book whose pages turn (`BookPages`, §6.25), `WordToken`; `StoryWait` while the story is written; then questions, then the result, one at a time |
| Result | Child | After the questions, its own screen: praise, `LevelUpCard` when the child moved forward, `StageBadge`, `lg` `UnitChip`s that changed; pinned Read it again + one way on |
| For grown-ups | Adult | "Children": one card per child (avatar, names, `StageBadge` per language; the card opens the parent view, a quiet "Teacher view" link beside it); "Settings": account + family code + this device in a 2-up grid (1 up on phone) |
| Mastery | Adult | Read-only. `Stat` row (reading level, maths level, last sessions); the rules in a closed `<details>`; `sm` `Tabs` for the languages the child learns; `md` `Tabs` Letters · Next up · Maths. Letters: `MasteryGrid`; Next up: `SkillGraph`; Maths: `MathsProgress` with `detail`. Parts: `MasteryGrid` + `SkillGraph` (next units, units waiting with each prerequisite as icon + "known"/"not yet", maths chain of status cards: icon + word) + `MathsProgress` with `detail` (every recent problem, the child's taps, outcome as icon + word) |
| Teach the cat | Child | Cat avatar (`sun` ring) + speech bubble (`sun-soft`), story of `WordToken`s (caught = `self_corrected`, shown = `substituted`, shape not colour alone), "cat reads" button, found counter. Maths: the cat's answer bubble, then ✓ / ✗ tiles (icon + word) |
| Parent | Adult | `md` `Tabs` Today · Progress · Stories · Settings (in the URL: `/parent/<id>/<tab>`), `sm` language `Tabs` at the top of Today and Progress. Today: `GrowthCard`, `AskYourChild`, struggle callout, home activities. Progress: `Stat` rows, `DayBars`, `SpeedChart` (§6.24), `UnitChip`s, `ProfileInsights`, `MathsProgress`. Stories: the story log. Settings: `PlanCard`, daily time, `ProfileSettings`, `ContentControls`, delete learner. Parts: `Stat` row, `UnitChip`s, `MathsProgress` (week stats, struggle callout, mistake kinds with a home tip), `ProfileSettings` (§6.18), `ContentControls` (on/off cards with a check mark and the word On/Off; theme chips ticked to avoid) |
| Generation detail | Adult | `VerifierLog` + illustration thumb + cost/latency stats |
| Teacher | Adult | Learner × unit heatmap table built from `sm` `UnitChip`s, sticky first column |
| Eval | Adult | Stat row + two-series bar chart (§2 dataviz) |
| Printable pack | Print | `@media print`: no chrome, `paper` → white, story text 28pt, outcomes off, a practice sheet of `lg` chips for the weakest units |

Adult layout: 240px left nav (`paper-sunken`, `body` links, active item `primary-soft`), content max-width 1200px.
Child layout: no nav. A single back arrow (76px, top-left) only.

---

## 8. Iconography and illustration

**Icons:** `lucide-react`, 1.75px stroke, 20px adult / 32px child, color `currentColor`.
No emoji in UI, except the 👏 tap markers in Clap the word (§6.19). The only non-lucide glyphs allowed are ✓ ✗ ↑ ↓ ↺ ‸ ♥ in mono contexts.
Where lucide lacks a glyph the child needs, take it from Phosphor (MIT, regular weight, `currentColor`), keeping its licence line: `ClapIcon` (§6.19).

**Illustrations:** generated, and must look like they belong to the UI. Append this to every illustrator prompt:

> Simple flat vector children's book illustration. Light sky background
> #EAF6FF. Bright palette: sky blue #38A8FF, leaf green #3DBB4F, sunny yellow
> #FFC800, coral red #FF5A5F, deep navy #1E2A4A for outlines. Soft rounded shapes, no gradients, no text, no letters. Animals or
> objects as main characters; any people shown small, simple, no detailed faces.
> Not photorealistic. Setting: rural or small-town Nepal.

---

## 9. Do / Don't

**Do**
- Use tokens only. No hex values in components.
- Use one `primary` button per view at most.
- Use real Nepali words with conjuncts and lower matras in every mock and styleguide entry.
- Use tabular numbers everywhere numbers align.
- Check the child screen at 360px wide.

**Don't**
- Gradients, glassmorphism, blurred blobs, gradient text, neon glows.
- Purple/indigo SaaS accents, dark mode, pure black backgrounds.
- Inter, Poppins, Montserrat, Roboto.
- Emoji as icons. Confetti or celebratory animation anywhere but the one `Celebration` (§6.21):
  never looping, never on every tap, never blocking the screen.
- Shadows on resting cards. Hover lift effects.
- `rounded-2xl`+ outside the child surface. Mixed radii within one view.
- Color as the only signal for any state.
- Centered multi-line body text.
- Lorem ipsum or English placeholder text in Nepali slots.

---

## 10. Prompts for the agent

- "Build `WordToken` per DESIGN.md §6.1 and add all outcome states to `/styleguide` with the Nepali word क्षेत्र and the English word ship."
- "Build `MasteryGrid` per §6.3 for Nepali with 2 consonants excluded and 3 practicing; show it in grayscale print preview."
- "Build `VerifierLog` per §6.4 from this attempts JSON: …"
- "Compose the Story/read screen from §7 using only existing components."
