"""Data loading + verifier factory. Cached; data files are read once per process."""

import json
from functools import lru_cache
from pathlib import Path

from athena.verifier.base import Verifier
from athena.verifier.english import EnglishVerifier, LexEntry, load_lexicon
from athena.verifier.nepali import NepaliVerifier

DATA = Path(__file__).resolve().parent.parent / "data"


@lru_cache
def en_lexicon() -> dict[str, LexEntry]:
    return load_lexicon(DATA / "en_lexicon.json")


@lru_cache
def ne_seed() -> list[dict]:
    return json.loads((DATA / "ne_seed.json").read_text(encoding="utf-8"))


# The first tricky words (phonics phase 2-3). The letter game shows 4 of 8, and tricky words are not in
# the teaching order, so the rest were never taught (pilot 2026-11-24: a 9-year-old with "igh" and
# "air" mastered had no "the", "to", "a" or "I", and got a word list instead of a story).
EN_CORE_TRICKY = ("the", "to", "said", "was", "you", "they", "he", "she", "we", "me", "be", "my", "of",
                  "no", "go", "so", "do", "are", "all")
CORE_TRICKY_AFTER = 3  # this many core tricky words read in the letter game: the child reads them all


def implied(language: str, mastery: frozenset[str]) -> frozenset[str]:
    """Units a child knows because of what they know: "a" with the letter a, "I" with i; the core
    tricky words once they read several of them."""
    if language != "en":
        return mastery
    extra = {"w:a"} if "g:a" in mastery else set()
    if "g:i" in mastery:
        extra.add("w:i")
    if sum(f"w:{w}" in mastery for w in EN_CORE_TRICKY) >= CORE_TRICKY_AFTER:
        extra.update(f"w:{w}" for w in EN_CORE_TRICKY)
    return mastery | extra


def verifier_for(language: str, mastery: frozenset[str], allowed_words: frozenset[str] = frozenset()) -> Verifier:
    if language == "ne":
        return NepaliVerifier(mastery, allowed_words)
    if language == "en":
        return EnglishVerifier(implied("en", mastery), en_lexicon(), allowed_words)
    raise ValueError(f"unknown language {language!r}")


def decodable_words(language: str, mastery: frozenset[str]) -> list[str]:
    """Every known word the learner can read right now."""
    if language == "ne":
        return [e["word"] for e in ne_seed() if set(e["signatures"]) <= mastery]
    v = verifier_for("en", mastery)
    return [w for w in en_lexicon() if v.verify(w).ok]
