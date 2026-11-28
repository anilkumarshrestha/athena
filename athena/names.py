"""A first name in Devanagari: checked by code, suggested by the model from the English spelling.

Onboarding asks the English name first and fills the Nepali box (Sita -> सीता); the grown-up can
fix it. The model knows how Nepali families spell names (vowel length, half letters), which a
letter-by-letter rule gets wrong. Its answer is only a suggestion: it is checked here, checked
again when the learner is saved, and cached by the lowercased English name.
"""

import hashlib
import json
import time
from pathlib import Path

from google.genai import types
from pydantic import BaseModel

from athena.config import genai_client
from athena.retry import with_retry
from athena.verifier.nepali import DecomposeError, decompose, normalize

CACHE = Path(__file__).resolve().parent.parent / "media" / "names"
MODEL = "gemini-3.1-flash-lite"
DEADLINE_S = 4  # the grown-up is typing: no long retries, they can type it themselves


def devanagari_name(v: str) -> str:
    """A first name in Devanagari letters only, well formed (it reaches the model prompt)."""
    v = normalize(v.strip())
    try:
        for part in v.split():
            decompose(part)
    except DecomposeError as e:
        raise ValueError("name must be written in Devanagari") from e
    return v


class _Name(BaseModel):
    nepali: str


def _ask(name_en: str) -> str:
    r = with_retry(
        lambda: genai_client().models.generate_content(
            model=MODEL,
            contents=(
                "Write this first name in Devanagari, the way a Nepali family would spell it "
                "(for example Sita -> सीता, Anil -> अनिल, Aarav -> आरव). Only the name, nothing else.\n\n"
                f"Name: {name_en}"
            ),
            config=types.GenerateContentConfig(response_mime_type="application/json", response_schema=_Name, temperature=0),
        ),
        "name",
        deadline=time.monotonic() + DEADLINE_S,
    )
    n = r.parsed if isinstance(r.parsed, _Name) else _Name.model_validate_json(r.text or "")
    return n.nepali


def to_nepali(name_en: str) -> str:
    """The Devanagari spelling of an English first name, or "" if the model gave no valid name."""
    name_en = " ".join(name_en.split())
    key = hashlib.sha256(name_en.lower().encode()).hexdigest()[:24]
    path = CACHE / f"{key}.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    try:
        ne = devanagari_name(_ask(name_en))
    except ValueError:
        ne = ""
    if not ne or len(ne) > 20:
        ne = ""
    CACHE.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(ne, ensure_ascii=False), encoding="utf-8")
    return ne
