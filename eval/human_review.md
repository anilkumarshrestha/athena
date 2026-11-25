# Eval B — native-speaker review of generated stories

Each story checked by a native Nepali reader for grammar, idiom and child-appropriateness.
Cause column: **constraint** = the correct word was blocked by the learner's mastery set;
**model** = the correct word was allowed, the model got it wrong; **style** = acceptable but unnatural.

| # | Date | Learner / preset | Verdict | Issues |
|---|---|---|---|---|
| 1 | 2026-10-17 | ram / `ne_mid` | ❌ fail (grammar) | see below |
| 2 | 2026-10-17 | sita / `ne_basic` | ❌ fail (nonsense) | word-list fallback shown as a sentence; see below |
| 3 | 2026-10-17 | (rule) | — | honorific verbs for elders; see below |
| 4 | 2026-10-17 | kiran / card check | ❌ fail (nonsense) | "story" from 2 readable words; see below |
| 5 | 2026-10-18 | ram / `ne_mid` | ❌ fail (grammar) | feminine verb for a boy; see below |

## 1 — ram / ne_mid

```
आज पानी आयो।
राम सानो झोला लियो।
राम नयाँ बाटो गयो।
पानीमा राम खुसी भयो।
```

| Wrong | Correct | Cause | Note |
|---|---|---|---|
| पानी आयो | पानी पर्यो | **constraint** | पर्यो needs conjunct र्य (not mastered); model swapped in a wrong verb instead of rephrasing |
| राम … लियो | रामले … लियो | **model** | ergative -ले missing on transitive past verb; रामले was allowed |
| राम खुसी भयो | राम रमायो | style | रमायो was allowed; minor |

**Action taken:** writer prompt now states the ergative rule, collocations, and "rephrase, never
substitute an unnatural word" (athena/agents/writer.py). Re-review after the change.

## 2 — sita / ne_basic

```
आमा र भात
अंगुर अचार अनि आए आगो आज आमा आयो आलु इनार उनको उनी
```

Not a story: the last-resort fallback (first 12 readable words, alphabetical) displayed as a sentence.

**Cause:** one writer call took 31.6s against a 20s budget (HTTP timeout only fires on a silent
connection), so no retry was possible; only one sentence of the draft verified.

**Actions:** budget now enforced with a hard deadline on the writer call; new **template**
fallback builds short grammatical sentences from readable words ("खेतमा कुखुरा छ।",
"भात तातो छ।"), all verified; the word list remains only as a last resort and is rendered as
separate practice words, not a sentence. Template output needs native review.

**Follow-up (native review of template output):** "मह तातो छ" and "आमाको बल" are grammatical but
not things people say. Templates now use natural pairings instead of free cross-products: each
noun lists only what is commonly said about it (मह मीठो; भात तातो/मीठो), and possessions fit the
owner (दिदीको बल, आमाको छाता). Maps live in athena/fallback.py.

## 3 — rule: respect for elders

Elders and older siblings (आमा, बुबा, हजुरआमा, काका, गुरु, दाइ, दिदी …) always take honorific
verbs: "आमा आउनुभयो", "दाइले खाना खानुभयो" — never "आमा आयो", "दाइले खायो". Child, younger
siblings and animals take plain forms.

**Actions:** writer prompt states the rule with examples; templates add honorific elder sentences
("आमा खेत जानुभयो", "हजुरआमा घरमा हुनुहुन्छ"); test asserts no elder sentence ends in a plain verb.

## 4 — kiran (pseudonym) / placed with 3 letters

```
म ऊ किरण
किरण, म, ऊ।
ऊ म किरण।
किरण ऊ म।
```

**Cause:** placement gave 3 letters (इ न स) + practising म, ऊ, no vowel signs → exactly two readable
words (म, ऊ). The verifier passed it (every word readable) but no story is possible with two words.
Practising units were picked by unlock value, which favours one-letter words for near-beginners.

**Actions:** (1) below 15 readable words no story is generated: **letter mode** (letter cards with an
example word to hear, adult marks each, same mastery rule, so the child grows into stories);
(2) until 30 readable words, new units follow a **starter order** (क ा म न र छ ि ल स ो …) that opens
real words fastest; placement uses it too. Regression test in tests/test_diagnostic.py.

## 5 — ram / gender agreement

```
राम बुबासँग धेरै खुसी भइन्।     (should be: … खुसी भयो)
```

**Cause:** Nepali past-tense verbs agree with gender (राम गयो / सीता गइन्); the writer had to guess the
child's gender from the name and guessed wrong.

**Actions:** optional boy / girl / prefer-not-to-say on the add-learner form (fixed choice); the writer
gets an explicit rule with examples (boy: गयो, भयो, खायो; girl: गइन्, भइन्, खाइन्); unspecified ->
present tense for the child ("राम खुसी छ"). Demo learners set (Sita girl, Ram boy). Live check: 3 Ram
stories, all masculine (लियो, गयो, धोयो, बोलायो, दियो).

## 6 — UI lines for the daily path (2026-11-23)

```
अझै पढौँ                 Read more (another round of the path)
यो हप्ता N दिन पढ्यौ!     You read on N days this week!
आज राम्रो पढ्यौ!          Great reading today!
आ सो मं बु बि शु श         day initials, week starting Sunday
```

**Verdict:** approved by the native reviewer as written. No changes.

## 7 — locked quest stop (2026-11-23)

```
पहिले यो सक!          (rude: a bare command)
पहिले यो सक्नुस्!      (approved)
```

**Action:** `athena/phrases.py` `quest_locked` changed; the spoken line is regenerated on next use
(and shipped by `scripts/warm_sounds.py`). Other short child commands (सुन, छान, हेर, देखाऊ) are
listed in `eval/nepali_review_batch_2.md` for the same check.

## 8 — batch 2, part 1: warmer, politer child lines (2026-11-23)

| Was | Now |
|---|---|
| नमस्ते {नाम}! पढ्न तयार? | नमस्ते {नाम}! पढ्न तयार हुनुहुन्छ? |
| फेरि सुन | फेरि सुन्नुस् |
| म तयार! | म तयार छु! |
| भोलि {जनावर}को कथा! | भोलि {जनावर}को कथा हेर्छौ है त! |
| के खेल्ने? | हामी के खेल्ने त? |
| बाटोमा नयाँ ठाउँ पुग्यौ! | नयाँ ठाउँ पुग्यौ! |

**Pattern:** complete, friendly sentences (verb included, a "let's"/"we" form, a soft है त) and
polite forms for instructions. Applied in `athena/phrases.py` and the screens.

## 9 — batch 2, part 2: polite instructions to the child (2026-11-23)

The reviewer asked for -नुस् forms instead of plain commands (सुन, छान, हेर, देखाऊ) everywhere:

| Was | Now |
|---|---|
| तिम्रो चित्र छान! / तिम्रो पढ्ने साथी छान! | आफ्नो चित्र छान्नुस्! / आफ्नो पढ्ने साथी छान्नुस्! |
| सुन, अनि त्यही अक्षर छान। | सुन्नुस्, अनि त्यही अक्षर छान्नुस्। |
| ...ताली बजाऊ। हेर! | ...ताली बजाउनुस्। हेर्नुस्! |
| ...फेरि सुन! | ...फेरि सुन्नुस्! |
| हो, मैले गल्ती गरेँ! अब तिमी देखाऊ। | हो, मैले गल्ती गरेँ! अब देखाउनुस् त! |
| तयार हुऔँ! अक्षर छोएर सुन। | तयार हुऔँ! अक्षर छोएर सुन्नुस्। |
| पहिले एउटा कथा पढ, अनि {buddy}लाई सिकाउन आऊ। | पहिले एउटा कथा पढ्नुस्, अनि {buddy}लाई सिकाउन आउनुस्। |
| कथा राम्ररी पढ्दै जाऊ, ... | कथा राम्ररी पढ्दै जानुस्, ... |
| {animal}लाई खोला तार्न मद्दत गर! | {animal}लाई खोला तार्न मद्दत गर्नुस्! |
| सुन, अनि अक्षर भन। | सुन्नुस्, अनि अक्षर भन्नुस्। |
| मलाई देखाऊ · सुनाऊ · सुन (buttons) | मलाई देखाउनुस् · सुनाउनुस् · सुन्नुस् |

तिम्रो became आफ्नो in the onboarding picks so the pronoun fits the polite verb. Spoken lines
(`athena/phrases.py`) and on-screen text changed together.

## 2026-11-25 — story choice title

| Was | Now |
|---|---|
| आज कुन कथा? | आज कुन कथा पढ्ने? |

The bare question read clipped; पढ्ने makes it a full, natural ask. Screen and spoken line changed together.

## 2026-11-25 — teach the buddy, tap prompt

| Was | Now |
|---|---|
| मैले गलत पढेका शब्दमा थिच! | मैले कुन शब्दमा गल्ती गरेँ? थिच्नुहोस्! |

Bare थिच is curt; the buddy now asks which word it got wrong, then a polite थिच्नुहोस्. Screen and spoken line changed together.
