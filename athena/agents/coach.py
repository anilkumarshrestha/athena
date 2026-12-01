"""Coach: home activities for parents, around the units the child is practising.

The model suggests activities; code decides which words the child is shown: every
child-facing word is run through the verifier against the child's current units, and
dropped if unreadable. Practice words also come straight from code (readable words
that contain a practising unit), so the list is useful even if the model fails.
Cached per learner, language and day.
"""

import time
from datetime import date

from google.genai import types
from pydantic import BaseModel, Field

from athena.config import genai_client, settings
from athena.lexicon import decodable_words, verifier_for
from athena.retry import with_retry


class Activity(BaseModel):
    title_ne: str
    title_en: str
    how_ne: str = Field(description="1-2 short sentences for the parent, polite तपाईं forms")
    how_en: str
    child_words: list[str] = Field(description="up to 4 words for the child to read")


class Activities(BaseModel):
    activities: list[Activity]


_cache: dict[tuple[str, str, str], tuple[list[dict], list[str]]] = {}


def practice_words(language: str, allowed: frozenset[str], practicing: list[str], n: int = 8) -> list[str]:
    """Readable words that exercise a practising unit (pure code)."""
    glyphs = [u.split(":", 1)[1] for u in practicing]
    words = [w for w in decodable_words(language, allowed) if any(g in w for g in glyphs)]
    return sorted(words, key=len)[:n]


def _gender(gender: str) -> str:
    return {"girl": " (a girl: she/her in English)", "boy": " (a boy: he/him in English)"}.get(
        gender, " (gender not given: use the name, not he/she, in English)")


def _names(names: dict[str, str]) -> str:
    """The child's name per text language: the Nepali text uses the Devanagari name, the English text
    the Latin one, never mixed ("Leoसंग", pilot 2026-11-23)."""
    ne, en = names.get("ne") or names.get("en", ""), names.get("en") or names.get("ne", "")
    return f"{en} (in the Nepali text write the name as {ne}, in the English text as {en})"


def activities(learner_id: str, language: str, names: dict[str, str], allowed: frozenset[str], practicing: list[str],
               interests: str, gender: str = "unspecified") -> tuple[list[dict], list[str]]:
    key = (learner_id, language, date.today().isoformat())
    if key in _cache:
        return _cache[key]
    words = practice_words(language, allowed, practicing)
    focus = ", ".join(u.split(":", 1)[1] for u in practicing) or "the letters they know"
    prompt = f"""You help parents in Nepal support a 4-10 year old learning to read {"Nepali" if language == "ne" else "English"}.
Child: {_names(names)}{_gender(gender)}. Likes: {interests}. Practising now: {focus}.
Words the child can already read that use these: {" ".join(words) or "(few yet)"}

Suggest 3 playful home activities, about 5 minutes each, using everyday household things.
No screens, nothing to buy, no worksheets. Warm and simple. Write for the parent, both Nepali
(polite तपाईं forms, natural everyday Nepali) and English. child_words: up to 4 words from the
list above for the child to read during the activity."""
    out: list[dict] = []
    try:
        r = with_retry(
            lambda: genai_client().models.generate_content(
                model=settings().writer_model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=Activities,
                    thinking_config=types.ThinkingConfig(thinking_level="low"),
                    temperature=0.7,
                    max_output_tokens=4096,
                ),
            ),
            "coach",
        )
        acts = r.parsed if isinstance(r.parsed, Activities) else Activities.model_validate_json(r.text or "")
        v = verifier_for(language, allowed)
        for a in acts.activities[:3]:
            d = a.model_dump()
            d["child_words"] = [w for w in a.child_words if v.verify(w).ok][:4]  # code decides
            out.append(d)
    except Exception:  # noqa: BLE001 - the practice words below still help
        out = []
    _cache[key] = (out, words)
    return out, words


def _clear_old(now: float | None = None) -> None:
    today = date.fromtimestamp(now or time.time()).isoformat()
    for k in [k for k in _cache if k[2] != today]:
        _cache.pop(k, None)


# --- parent summary: the model phrases facts computed in code ---------------------------

class Summary(BaseModel):
    ne: str = Field(description="2-3 short sentences in natural Nepali for a parent, polite तपाईं forms")
    en: str = Field(description="the same in plain English")


_summary_cache: dict[tuple[str, str, int], dict] = {}
SUMMARY_CACHE_MAX = 500


def prune() -> None:
    """Only today's activities can be asked for again; parent notes past the cap are made again."""
    today = date.today().isoformat()
    for k in [k for k in list(_cache) if k[2] != today]:
        _cache.pop(k, None)
    if len(_summary_cache) > SUMMARY_CACHE_MAX:
        _summary_cache.clear()


def summary(learner_id: str, language: str, names: dict[str, str], facts: dict, version: int,
            gender: str = "unspecified") -> dict:
    """facts: groups, patterns, pace from athena/insights.py. Cached until a new session."""
    key = (learner_id, language, version)
    if key in _summary_cache:
        return _summary_cache[key]
    import json as _json

    name = names.get("ne") or names.get("en", "")
    prompt = f"""Write a short, warm progress note for the parent of {_names(names)}{_gender(gender)}, a child learning to read
{"Nepali" if language == "ne" else "English"}. Use ONLY these facts; do not add numbers, letters or claims
that are not in them. Mention one strength, one thing to practise, and one encouraging line.
If there is little data yet, say so kindly.
Nepali: address the parent politely (तपाईं, -नुहोस्), but refer to the child with PLAIN verbs and pronouns,
as Nepali parents do: "{name}ले स्वर राम्रोसँग सिकेको छ", "उसलाई ... अभ्यास गराउनुहोस्". Never उहाँ or
-नुभएको for the child.

Facts (computed by the app):
{_json.dumps(facts, ensure_ascii=False)}"""
    try:
        r = with_retry(
            lambda: genai_client().models.generate_content(
                model=settings().writer_model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=Summary,
                    thinking_config=types.ThinkingConfig(thinking_level="low"),
                    temperature=0.4,
                    max_output_tokens=2048,
                ),
            ),
            "summary",
        )
        out = (r.parsed if isinstance(r.parsed, Summary) else Summary.model_validate_json(r.text or "")).model_dump()
    except Exception:  # noqa: BLE001 - the numbers on the page still stand on their own
        out = {"ne": "", "en": ""}
    _summary_cache[key] = out
    return out
