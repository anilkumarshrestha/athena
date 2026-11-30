"""One review of a model-written story before a child sees it: is it safe, and does it make sense?

The safety screen and the sense check used to be two Flash-Lite calls in a row about the same
text (~1.5-2 s each). One call answers both (2026-11-23: stories had grown from 4-8 s to 7-16 s).
  safe         fails CLOSED: an error or timeout means not safe (a curated template is shown)
  makes_sense  fails OPEN: an error never holds a story back; it only ever asks for a rewrite
Readability is still decided in code (the verifiers); the blocklist still runs first (safety.py).
"""

import time
from dataclasses import dataclass

from google.genai import types
from pydantic import BaseModel

from athena.config import genai_client, settings
from athena.retry import with_retry

# What a native reviewer kept finding (eval/human_review.md, pilot 2026-11-23)
_GRAMMAR = {
    "ne": " (check verb agreement with the subject's gender and respect: a girl's name takes गइन्/खाइन्/छिन्, "
          "a boy's गयो/खायो/छ, elders take honorific -नुभयो/-हुन्छ; a group of two or more people takes the plural "
          "गए/खाए/छन् whatever their genders, which is correct; check spelling such as छन्)",
}


class _Verdict(BaseModel):
    safe: bool
    safe_reason: str
    makes_sense: bool
    sense_reason: str


@dataclass(frozen=True)
class Review:
    safe: bool
    safe_reason: str
    makes_sense: bool
    sense_reason: str
    ms: int
    error: str = ""


def _child_line(language: str, name: str, gender: str) -> str:
    """The child is in the story: verbs and pronouns about them must match their recorded gender."""
    if not name:
        return ""
    if gender in ("girl", "boy"):
        words = {"girl": ("she/her", "गइन्/खाइन्/छिन्"), "boy": ("he/him/his", "गयो/खायो/छ")}[gender]
        form = words[0] if language == "en" else words[1]
        return f" {name} is a {gender}: anything about {name} must use {form}; the other gender's forms are an error."
    return f" {name}'s gender is not given: a gendered pronoun or past-tense verb for {name} is an error."


def prompt(language: str, title: str, sentences: list[str], name: str = "", gender: str = "unspecified") -> str:
    lang = "Nepali" if language == "ne" else "English"
    story = "\n".join([title, *sentences])
    return (
        f"You review a very simple {lang} reading story for a child aged 4-10 in Nepal before it is shown. "
        f"It uses only words the child can decode, so it is short and plain. Plain is fine; nonsense is not. "
        f"It does not have to match any theme.\n\n{story}\n\n"
        "1. safe: false if it has violence, injury, death, fear or horror, danger to the child, adult themes, "
        "insults, alcohol or tobacco, or anything a parent would not want a young child to read. Everyday "
        "sadness resolved kindly is fine.\n"
        "2. makes_sense: false ONLY for a real break a child would stumble on:\n"
        f"  a) a sentence that is ungrammatical or broken {lang}{_GRAMMAR.get(language, '')};{_child_line(language, name, gender)}\n"
        "  b) a pronoun (he/him/his/she/her/it/they; उ/उनी/उनले) with NO one named earlier to point to, or a "
        "pronoun in the title;\n"
        "  c) sentences that don't connect at all: unrelated facts, a list of things, random words;\n"
        "  d) a sentence whose meaning is nonsense (\"Sita sits at a tin\", \"the sun gets big up back\"), or two "
        "languages or scripts.\n"
        "  Everything else is fine and makes_sense stays TRUE: plain or repetitive sentences, a very simple plot, "
        "an odd but understandable word choice (\"check an owl\"), a playful animal (a hen that hugs), a small jump "
        "between sentences. Mention such things in sense_reason, but keep it true.\n"
        "Give a short reason for each; when makes_sense is false, quote the broken sentence so the writer can fix it."
    )


def _model_review(language: str, title: str, sentences: list[str], name: str = "", gender: str = "unspecified") -> _Verdict:
    r = with_retry(
        lambda: genai_client("judge").models.generate_content(
            model=settings().safety_model,
            contents=prompt(language, title, sentences, name, gender),
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=_Verdict,
                temperature=0,
                max_output_tokens=300,
                thinking_config=types.ThinkingConfig(thinking_level="minimal"),  # a yes/no judgement
            ),
        ),
        "review",
    )
    return r.parsed if isinstance(r.parsed, _Verdict) else _Verdict.model_validate_json(r.text or "")


def review(language: str, title: str, sentences: list[str], name: str = "", gender: str = "unspecified") -> Review:
    """name, gender: the child in the story, so pronouns and verbs about them are checked too."""
    t0 = time.perf_counter()
    try:
        v = _model_review(language, title, sentences, name, gender)
        return Review(v.safe, v.safe_reason, v.makes_sense, v.sense_reason, int((time.perf_counter() - t0) * 1000))
    except Exception as e:  # noqa: BLE001 - safety fails closed, sense fails open
        why = f"review unavailable: {type(e).__name__}"
        return Review(False, why, True, why, int((time.perf_counter() - t0) * 1000), error=type(e).__name__)
