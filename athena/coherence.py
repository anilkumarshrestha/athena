"""Does the story make sense? (pilot 2026-11-23: some stories were "random words").

The verifier guarantees every word is readable; it cannot tell whether the sentences add up to a
story. A cheap model (Flash-Lite, like the safety screen) answers yes/no with a reason, which goes
back to the writer as feedback. It only ever blocks: readability is still decided in code. It fails
open (an outage or timeout never holds a story back), and is skipped for word lists.
"""

from pydantic import BaseModel
from google.genai import types

from athena.config import genai_client, settings
from athena.retry import with_retry


# What a native reviewer kept finding (eval/human_review.md, pilot 2026-11-23)
_GRAMMAR = {
    "ne": " (check verb agreement with the subject's gender and respect: a girl's name takes गइन्/खाइन्/छिन्, "
          "a boy's गयो/खायो/छ, elders take honorific -नुभयो/-हुन्छ; check spelling such as छन्)",
}


class _Verdict(BaseModel):
    makes_sense: bool
    reason: str


def _model_judge(language: str, title: str, sentences: list[str], theme: str) -> tuple[bool, str]:
    lang = "Nepali" if language == "ne" else "English"
    story = "\n".join([title, *sentences])
    r = with_retry(
        lambda: genai_client("judge").models.generate_content(
            model=settings().safety_model,
            contents=(
                f"You check a very simple {lang} reading story for a child aged 4-10 in Nepal. It uses only "
                f"words the child can decode, so it is short and plain; that is fine. It does not have to match "
                f"any theme.\n\n{story}\n\nIt FAILS only if: a sentence is ungrammatical or broken in {lang}"
                f"{_GRAMMAR.get(language, '')}; the sentences do not connect into one small story (unrelated facts, "
                "a list of things, random words); something is nonsense; or it mixes languages or scripts. "
                "Repetition and very simple plots are fine. Answer makes_sense and, if not, a short reason the "
                "writer can fix (name the sentence)."
            ),
            config=types.GenerateContentConfig(
                response_mime_type="application/json", response_schema=_Verdict, temperature=0
            ),
        ),
        "coherence",
    )
    v = r.parsed if isinstance(r.parsed, _Verdict) else _Verdict.model_validate_json(r.text or "")
    return v.makes_sense, v.reason


def check(language: str, title: str, sentences: list[str], theme: str) -> tuple[bool, str]:
    """(makes sense?, reason). Fails open: any error counts as a pass, logged by the caller."""
    try:
        return _model_judge(language, title, sentences, theme)
    except Exception as e:  # noqa: BLE001 - fail open: an outage must not block stories
        return True, f"judge unavailable: {type(e).__name__}"
