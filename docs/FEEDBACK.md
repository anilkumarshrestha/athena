# Feedback log: what we heard and what we changed

Every piece of feedback on Athena, and what we did about it. One line per item, newest first.
Detail lives in the linked files; this file is the index.

## Sources

| Source | When | Who | Detail |
|---|---|---|---|
| School pilot | 2026-11-23 to 24 | Bagmati Boarding School: 6 average students, classes 1 to 3, ages 7 to 9 | [TODO.md, PILOT-1](../TODO.md) |
| Native review | 2026-10-17 onward | Both team members (native Nepali speakers) read generated stories and every Nepali UI line | [eval/human_review.md](../eval/human_review.md), [batch 2](../eval/nepali_review_batch_2.md), [batch 3](../eval/story_review_batch_3.md) |
| UX audit | 2026-11-22, status 2026-11-27 | Team, after children in the pilot struggled with too few instructions | [docs/UX_AUDIT.md](UX_AUDIT.md) |
| Evaluation | 2026-10-17 onward | Automated runs (`eval/run_eval.py`, `eval/grade_stories.py`) | [eval/results/](../eval/results/) |

## What the pilot showed, by class

| Class | What we saw |
|---|---|
| 3 | Did well. Almost no trouble using the app; read both English and Nepali stories. |
| 2 | Did well. Some got stuck on Nepali words with क्ष, च्या and झ, then tried again and learned them. |
| 1 | Struggled with some English and Nepali words; seemed to learn as they went. |
| All | Enjoyed the maths game. Got excited about seeing friends' names in a story. Some didn't know what to do next: too few instructions. |

## Log

| Date | Source | What we saw | What we changed | Proof | Status |
|---|---|---|---|---|---|
| 2026-12-01 | Team test | Nepali maths about बिरालो showed a striped orange cat that read as a tiger (Sita's own picture); Sita's story (सीता … भइन्) was drawn with a boy | Word pictures get an English meaning for look-alike animals (cat: plain pet cat, never a tiger), cat pictures redrawn; story pictures are told the child is a girl or boy | `tests/test_picture_prompts.py` | Done |
| 2026-11-28 | Pilot | Class 3 found adding and taking away too easy; ready for "times" | Maths level 6: multiplying as equal groups, times tables to 5 (answer computed in code, meaning check, group pictures) | `6e3f07d` | Done |
| 2026-11-27 | Pilot | 7% of Nepali and 0% of English pilot stories made sense; many were words strung together for their letters | Plan before writing; three plots from code; one good and one bad example in the prompt; sense check that blocks real breaks | `78cf710`, `167dd30`; smallest size: sense ne 60% → 83%, en 12% → 57% (`eval/grade_stories.py`) | Done (English size 3 still 29%, see Open) |
| 2026-11-25 | Pilot | Children excited to see their friends' names in a story | Onboarding takes up to 3 best friends (first names, letters only); a friend joins about half the stories; names always allowed like the child's own | `1c44018`; `athena/agents/planner.py` `FRIEND_SHARE` | Done |
| 2026-11-25 | Native review | आज कुन कथा? read clipped; bare थिच was curt | आज कुन कथा पढ्ने?; मैले कुन शब्दमा गल्ती गरेँ? थिच्नुहोस्! | [human_review.md](../eval/human_review.md) 2026-11-25 | Done |
| 2026-11-24 | Pilot | A 9-year-old got a word list instead of a story: core letters demoted at once, "the/to/a/I" never taught | Core letters are practised, never sat out; "a"/"I" come with their letters; core tricky words come together | `b043364`; that child: 385 → 927 readable words, 4 live stories, 0 word lists | Done |
| 2026-11-23 | Pilot | Some children didn't know what to do: too few instructions, many can't read them | UX audit, then: every child instruction spoken, a sound on every tap, quest-map home, Today path ending on a Done screen, core buttons ≥76px, grown-up content behind the gate | `0fa1773` (audit), `3d9121b`, `c789cc3`, `155e32d`, `d268e53`, `4241c13`; 360/768px re-check `6cd0729` | Done (open items in UX_AUDIT §9) |
| 2026-11-23 | Pilot | "Leoसंग 3 pen" instead of "Leo has 3 pens": English and Nepali mixed | One script per story: English check rejects Devanagari, Nepali rejects Latin; case endings only in Nepali prompts | `6465cc0`; eval 0 mixed script; maths eval 12/12, 0 mixed (`798bd9c`) | Done |
| 2026-11-23 | Pilot | Child picked mango, got a story about plums | Theme is what the child picked; an unreadable favourite isn't offered; picture from the story's own key word | `db5a456`; theme word in 83 to 88% of eval stories | Done |
| 2026-11-23 | Pilot | A girl was called "him" | Pronouns and Nepali verbs from the recorded gender; the review checks them | `7854426`; live check: 6 English stories, 0 wrong pronouns | Done |
| 2026-11-23 | Pilot | Too easy for class 2 and 3: aced the letter game, still got the smallest stories | Story sizes 4 to 6; start from age and letter game (incl. speed); faster climb; maths levels 4 and 5 | `8716e14`, `1fcffdf` | Done |
| 2026-11-23 | Pilot | Stories slow; one slow call meant a word list | One Flash-Lite call for safety and sense; hedged writer calls (second call after 6 s) | `0f4a81b`, `519a10b`; worst writer call 26.7 s → 11.7 s | Done |
| 2026-11-23 | Native review | Bare commands to the child (सक!, सुन, छान, हेर) sound rude | Polite -नुस् forms everywhere; warmer full sentences | `4e45fe4`, `1d239f0`; [human_review.md](../eval/human_review.md) §7 to 9 | Done |
| 2026-10-19 | Native review | Template stories grammatical but unnatural (मह तातो, आमाको बल) | Templates use pairs people say (भात तातो, दिदीको बल) | `136bb18`; `athena/fallback.py` | Done |
| 2026-10-18 | Native review | Feminine verb for a boy (राम … भइन्) | Optional gender on the add-learner form; verb rule with examples | `5b83e62`; 3 live Ram stories all masculine | Done |
| 2026-10-17 | Native review | Plain verbs for elders (आमा आयो) | Honorific rule in the writer prompt; honorific templates; test that no elder sentence ends in a plain verb | [human_review.md](../eval/human_review.md) §3 | Done |
| 2026-10-17 | Native review | A "story" made of 2 readable words for a near-beginner | Letter mode below the story threshold (now 25 readable words); starter letter order | `7daafa2` | Done |
| 2026-10-17 | Native review | Word-list fallback shown as a sentence after a slow call | Hard writer deadline; template fallback; word list only as separate practice words | [human_review.md](../eval/human_review.md) §2 | Done |
| 2026-10-17 | Native review | Missing ergative -ले (राम … लियो) | Ergative rule and collocations in the writer prompt | [human_review.md](../eval/human_review.md) §1 | Done |

## Open

| From | What | Next step |
|---|---|---|
| Pilot, class 2 | Stuck on क्ष, च्या, झ | No targeted change yet: help cards and retries worked. Check these letters first on the next visit |
| Pilot, class 1 | Struggled with some words in both languages | Watch on the next visit; letter mode and help cards are the current answer |
| Pilot | English stories at size 3 make sense only 29% of the time | TODO P11c: an English example per size, a list of filler words to avoid |
| Pilot | Nepali stories at sizes 4 to 6 still fall back often | TODO P5b: word-bank-first prompts for long stories |
| Native review | Story review batch 3 (10 English, 10 Nepali) not yet read | TODO P11b, [story_review_batch_3.md](../eval/story_review_batch_3.md) |
| Pilot | Did the fixes help these children? | Second visit to the same children at Bagmati Boarding School |
