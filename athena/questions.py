"""Did the child understand the story? (UX_AUDIT P7, §8.5)

After reading, the buddy asks 1-3 questions aloud; the child answers by tapping one of three
pictures, so a child who can't read yet can still answer. Model proposes, code decides:
  - Flash-Lite proposes questions: the answer is a concrete noun from the story, plus two wrong
    nouns of the same kind that are NOT in the story
  - code checks each: the answer is in the story (its sentence is known, for "let's look back"),
    the wrong ones are not, all three have pictures (agents/picture.concrete_noun), one script,
    nothing on the blocklist
  - answerable: a second Flash-Lite call, given the story and the three options but not the
    answer, must pick the same one
  - fallback, pure code: "What was in the story?" with a picturable noun from it
Questions are spoken (their text never has to be readable by the child) and generated after the
story is shown, while the child reads, so stories are never slower.
"""

import random
from dataclasses import dataclass, field

from google.genai import types
from pydantic import BaseModel

from athena.agents.picture import EN_NOUNS, _ne_nouns, concrete_noun
from athena.config import genai_client, settings
from athena.retry import with_retry
from athena.safety import blocklisted
from athena.verifier.english import foreign_words, tokenize as en_tokenize
from athena.verifier.nepali import tokenize as ne_tokenize


def n_for_age(age: str | None) -> int:
    """How many questions: 1 for ages 4-5, 2 for 6-8, 3 for 9+ (UX_AUDIT §8.5)."""
    try:
        a = int(str(age).rstrip("+"))
    except (TypeError, ValueError):
        return 2
    return 1 if a <= 5 else 2 if a <= 8 else 3


@dataclass
class Question:
    question: str
    answer: str  # the word as the story has it
    options: list[str]  # three words, answer among them, shuffled
    pictures: dict[str, str]  # option word -> picture noun (/api/pictures/{lang}/{noun})
    sentence: int  # index of the story sentence that holds the answer ("let's look back")
    source: str = "model"  # model | fallback
    tries: list[str] = field(default_factory=list)  # what the child tapped


class _Q(BaseModel):
    question: str
    answer: str
    wrong: list[str]


class _Qs(BaseModel):
    questions: list[_Q]


class _Pick(BaseModel):
    answer: str


def _tokens(language: str, text: str) -> list[str]:
    return ne_tokenize(text) if language == "ne" else en_tokenize(text)


def _nouns_by_sentence(language: str, sentences: list[str]) -> list[set[str]]:
    return [{n for t in _tokens(language, s) if (n := concrete_noun(language, t))} for s in sentences]


def _one_script(language: str, text: str) -> bool:
    if language == "en":
        return not foreign_words(text)
    return not any("a" <= c.lower() <= "z" for c in text)


def _llm(prompt: str, schema):
    r = with_retry(
        lambda: genai_client("judge").models.generate_content(
            model=settings().safety_model,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json", response_schema=schema, temperature=0.3,
                max_output_tokens=600, thinking_config=types.ThinkingConfig(thinking_level="minimal"),
            ),
        ),
        "questions",
    )
    return r.parsed if isinstance(r.parsed, schema) else schema.model_validate_json(r.text or "")


def _propose(language: str, title: str, sentences: list[str], n: int) -> list[_Q]:
    lang = "Nepali" if language == "ne" else "English"
    story = "\n".join([title, *sentences])
    return _llm(
        f"A child aged 4-10 in Nepal just read this {lang} story aloud:\n\n{story}\n\n"
        f"Write {n} short questions in simple {lang} that check they understood it (who did something, what "
        "they ate/found/saw/wanted, where they went). Each question is answered by ONE concrete noun you could "
        "draw (an animal, food, object or place) that appears in the story, written exactly as in the story. "
        "Also give two WRONG answers: concrete nouns of the same kind that do NOT appear in the story. "
        f"Only {lang} words in {lang} script. Warm and simple; the questions will be read aloud to the child.",
        _Qs,
    ).questions[:n]


def _answerable(language: str, title: str, sentences: list[str], question: str, options: list[str]) -> str:
    lang = "Nepali" if language == "ne" else "English"
    story = "\n".join([title, *sentences])
    return _llm(
        f"Story ({lang}):\n{story}\n\nQuestion: {question}\nOptions: {', '.join(options)}\n"
        "Answer with exactly one of the options, as written.",
        _Pick,
    ).answer.strip()


def check(language: str, sentences: list[str], q: _Q, rng: random.Random) -> Question | None:
    """A proposed question, if it passes every check in code (not answerability: see questions_for)."""
    by_sentence = _nouns_by_sentence(language, sentences)
    in_story = set().union(*by_sentence) if by_sentence else set()
    ans = concrete_noun(language, q.answer.strip())
    if not ans or ans not in in_story or not q.question.strip():
        return None
    wrong, seen = [], {ans}
    for w in q.wrong:
        n = concrete_noun(language, w.strip())
        if n and n not in in_story and n not in seen:
            wrong.append((w.strip(), n))
            seen.add(n)
    if len(wrong) < 2:
        return None
    if not _one_script(language, " ".join([q.question, q.answer, *(w for w, _ in wrong)])):
        return None
    if blocklisted(language, _tokens(language, " ".join([q.question, q.answer, *(w for w, _ in wrong)]))):
        return None
    options = [q.answer.strip(), wrong[0][0], wrong[1][0]]
    pictures = {q.answer.strip(): ans, wrong[0][0]: wrong[0][1], wrong[1][0]: wrong[1][1]}
    rng.shuffle(options)
    sentence = next(i for i, ns in enumerate(by_sentence) if ans in ns)
    return Question(q.question.strip(), q.answer.strip(), options, pictures, sentence)


FALLBACK_Q = {"ne": "कथामा के थियो?", "en": "What was in the story?"}


def fallback(language: str, sentences: list[str], rng: random.Random) -> Question | None:
    """Pure code: a picturable noun from the story among two that are not in it."""
    by_sentence = _nouns_by_sentence(language, sentences)
    in_story = [n for ns in by_sentence for n in sorted(ns)]
    if not in_story:
        return None
    ans = in_story[0]
    pool = sorted((EN_NOUNS if language == "en" else _ne_nouns()) - set(in_story))
    if len(pool) < 2:
        return None
    wrong = rng.sample(pool, 2)
    options = [ans, *wrong]
    rng.shuffle(options)
    sentence = next(i for i, ns in enumerate(by_sentence) if ans in ns)
    return Question(FALLBACK_Q[language], ans, options, {o: o for o in options}, sentence, source="fallback")


def questions_for(language: str, title: str, sentences: list[str], n: int, seed: int | None = None) -> list[Question]:
    """Up to n checked questions; a code-built one if the model offers none that pass."""
    rng = random.Random(seed)
    out: list[Question] = []
    try:
        for q in _propose(language, title, sentences, n + 1):  # one spare: some won't pass
            c = check(language, sentences, q, rng)
            if c and len(out) < n and _answerable(language, title, sentences, c.question, c.options) == c.answer:
                out.append(c)
    except Exception:  # noqa: BLE001 - questions are a bonus: never block the story
        out = []
    if not out and (f := fallback(language, sentences, rng)):
        out.append(f)
    return out
