"""Placement diagnostic: a short, playful card check that sets a new learner's start.

The child reads a big card aloud; the adult beside them taps "read it" or "not yet".
Adult judgement, not STT: faster (no 3 s round trip per card) and more reliable for
young children's speech. The child never sees "wrong", only the next card.

Tiers get harder; the check stops after the first tier the child finds hard.
  tier passed (>= 80%) -> every unit of the tier is mastered, tested or not, except
                          the units of cards missed (those become practising)
  tier failed           -> only units of cards read are mastered; stop
Level follows from how far the child got. Pure code; explainable to a parent.
"""

import random
from dataclasses import dataclass, field

from athena.verifier.english import _PHASES, grapheme_signatures
from athena.verifier.nepali import decompose

PASS = 0.8
MAX_PRACTICING = 2
# Pilot 2026-11-23: class 2-3 children aced the check and still got the smallest stories.
WORD_CARDS = 5  # word tiers had 4 cards: one slip (3/4) failed them, against the screen's early pass
SENTENCE_LEVEL = 4  # reading short sentences aloud places a child at story size 4
QUICK_SENTENCE_MS = 6_000  # sentences read this fast: one more story size (capped at MAX_PLACED)
MAX_PLACED = 5


@dataclass(frozen=True)
class Card:
    id: str
    text: str
    tests: tuple[str, ...]  # units the card checks
    options: tuple[str, ...] = ()  # listen cards: tiles to tap, the answer among them


@dataclass(frozen=True)
class Tier:
    number: int
    name: str
    inventory: tuple[str, ...]  # units credited when the tier is passed
    cards: tuple[Card, ...]
    always: bool = False  # asked even after an earlier tier stops the check (tricky words)
    level_if_passed: int = 1
    kind: str = "read"  # "read": child reads, adult marks · "listen": child hears + taps, self-scored


@dataclass
class Placement:
    recognized: set[str] = field(default_factory=set)  # found by sound, not yet read
    mastered: set[str] = field(default_factory=set)
    practicing: list[str] = field(default_factory=list)
    level: int = 1
    reached_tier: int = 0


def _ne_units(word: str) -> tuple[str, ...]:
    out: list[str] = []
    for u in decompose(word):
        out.extend(s for s in sorted(u.signatures()) if s not in out)
    return tuple(out)


LISTEN_CARDS = 4


def _listen_tier(rng: random.Random, prefix: str, letters: list[str], sig: str) -> Tier:
    """Hear a letter, tap it among 3 tiles. Works for children who cannot read yet."""
    targets = rng.sample(letters, LISTEN_CARDS)
    cards = []
    for i, t in enumerate(targets):
        options = [t, *rng.sample([x for x in letters if x != t], 2)]
        rng.shuffle(options)
        cards.append(Card(f"{prefix}{i}", t, (f"{sig}:{t}",), tuple(options)))
    return Tier(0, "listen and find", (), tuple(cards), always=True, kind="listen")


# --- Nepali ------------------------------------------------------------------------

_NE_T1 = "अ आ इ उ क ग म न प र ल स त द ब ह".split()
_NE_T2 = "ए ओ ई ऊ ख घ च छ ज झ ट ठ ड ढ थ ध फ भ य व श".split()
_NE_T3 = ["का", "कि", "की", "कु", "कू", "के", "कै", "को", "कौ", "कं", "माँ"]
_NE_T4 = ["आमा", "बाबा", "घर", "बिरालो", "कुकुर", "पानी", "दूध", "केरा", "खेत", "किताब", "हात", "रोटी"]
_NE_T5 = ["स्कुल", "हात्ती", "बच्चा", "खुट्टा", "सुन्तला", "झ्याल", "बाख्रा", "जुत्ता", "क्षमा", "पत्र"]
_NE_T6 = ["आमा बजार जानुभयो।", "बिरालो दूध पिउँछ।", "हामी स्कुल जान्छौँ।", "भाइ बल खेल्छ।", "बाख्रा घाँस खान्छ।",
          "दिदी किताब पढ्छिन्।", "आज पानी पर्‍यो।"]


def _ne_sentence_units(sentence: str) -> tuple[str, ...]:
    out: list[str] = []
    for w in sentence.replace("।", " ").split():
        out.extend(s for s in _ne_units(w) if s not in out)
    return tuple(out)


def _ne_tiers(rng: random.Random) -> list[Tier]:
    def cards(prefix: str, texts: list[str], n: int, tests) -> tuple[Card, ...]:
        pick = rng.sample(texts, min(n, len(texts)))
        return tuple(Card(f"{prefix}{i}", t, tests(t)) for i, t in enumerate(pick))

    letter = lambda t: (f"c:{t}",)  # noqa: E731
    matra = lambda t: tuple(s for s in _ne_units(t) if s.startswith("m:"))  # noqa: E731
    conj = lambda t: tuple(s for s in _ne_units(t) if s.startswith("k:"))  # noqa: E731
    t3_inv = tuple(sorted({s for t in _NE_T3 for s in matra(t)}))
    t5_inv = tuple(sorted({s for t in _NE_T5 for s in conj(t)}))
    return [
        _listen_tier(rng, "n0-", _NE_T1, "c"),
        Tier(1, "letters", tuple(f"c:{c}" for c in _NE_T1), cards("n1-", _NE_T1, 5, letter)),
        Tier(2, "more letters", tuple(f"c:{c}" for c in _NE_T2), cards("n2-", _NE_T2, 5, letter)),
        Tier(3, "vowel signs", t3_inv, cards("n3-", _NE_T3, 5, matra)),
        # Words use earlier units; passing them shows the child blends. They test their units.
        Tier(4, "words", (), cards("n4-", _NE_T4, WORD_CARDS, _ne_units), level_if_passed=2),
        Tier(5, "joined letters", t5_inv, cards("n5-", _NE_T5, WORD_CARDS, conj), level_if_passed=3),
        # a short sentence read aloud: a reader, not only a decoder of single words
        Tier(6, "sentences", (), cards("n6-", _NE_T6, 3, _ne_sentence_units), level_if_passed=SENTENCE_LEVEL),
    ]


# --- English -------------------------------------------------------------------------

_EN_SET1 = "s a t p i n".split()
_EN_SET2 = "m d g o c k ck e u r h b f l".split()
_EN_DIGRAPHS = "sh ch th ng ff ll ss".split()
_EN_CVC = ["cat", "dog", "sun", "pig", "bed", "hen", "cup", "map", "ship", "chip", "fish", "duck"]
_EN_TEAMS = ["rain", "boat", "feet", "moon", "car", "light", "fork", "cow", "coin"]
_EN_TRICKY = ["the", "said", "was", "you", "they", "to", "he", "she"]
_EN_SENTENCES = ["The dog ran to the park.", "I can see a big ship.", "The cat sat in the sun.",
                 "We had fish for lunch.", "She got a red hat.", "The frog can jump far."]
_EN_P3_TEAMS = tuple(f"g:{g}" for g in "ai ee igh oa oo ar or ur ow oi ear air er".split())


def _en_tiers(rng: random.Random) -> list[Tier]:
    from athena.lexicon import en_lexicon

    lex = en_lexicon()

    def gtests(word: str) -> tuple[str, ...]:
        e = lex.get(word)
        return tuple(grapheme_signatures(e.graphemes)) if e and e.graphemes else ()

    def cards(prefix: str, texts: list[str], n: int, tests) -> tuple[Card, ...]:
        pick = rng.sample(texts, min(n, len(texts)))
        return tuple(Card(f"{prefix}{i}", t, tests(t)) for i, t in enumerate(pick))

    def stests(sentence: str) -> tuple[str, ...]:
        out: list[str] = []
        for w in sentence.lower().strip(".").split():
            out.extend(s for s in gtests(w) if s not in out)
        return tuple(out)

    g = lambda t: (f"g:{t}",)  # noqa: E731
    return [
        _listen_tier(rng, "e0-", _EN_SET1 + "m d g o".split(), "g"),
        Tier(1, "first sounds", tuple(f"g:{x}" for x in _EN_SET1), cards("e1-", _EN_SET1, 5, g)),
        Tier(2, "more sounds", tuple(f"g:{x}" for x in _EN_SET2), cards("e2-", _EN_SET2, 5, g)),
        Tier(3, "two letters, one sound", tuple(f"g:{x}" for x in _EN_DIGRAPHS), cards("e3-", _EN_DIGRAPHS, 5, g)),
        Tier(4, "short words", (), cards("e4-", _EN_CVC, WORD_CARDS, gtests), level_if_passed=2),
        Tier(5, "vowel teams", _EN_P3_TEAMS, cards("e5-", _EN_TEAMS, WORD_CARDS, gtests), level_if_passed=3),
        Tier(6, "sentences", (), cards("e6-", _EN_SENTENCES, 3, stests), level_if_passed=SENTENCE_LEVEL),
        Tier(7, "tricky words", (), cards("e7-", _EN_TRICKY, 4, lambda t: (f"w:{t}",)), always=True),
    ]


def diagnostic(language: str, seed: int = 0) -> list[Tier]:
    rng = random.Random(seed)
    return _ne_tiers(rng) if language == "ne" else _en_tiers(rng)


def place(language: str, tiers: list[Tier], responses: dict[str, bool], times_ms: dict[str, int] | None = None) -> Placement:
    """times_ms: how long each card took (card id -> ms), from the screen. Sentences read quickly
    add one story size: a fluent reader starts above the plain sentence level."""
    p = Placement()
    missed: list[str] = []
    stopped = False
    for tier in tiers:
        if tier.kind == "listen":
            p.recognized.update(u for c in tier.cards if responses.get(c.id) for u in c.tests)
            continue
        if stopped and not tier.always:
            continue
        asked = [c for c in tier.cards if c.id in responses]
        if not asked:
            if not tier.always:
                stopped = True
            continue
        read = [c for c in asked if responses[c.id]]
        for c in read:
            p.mastered.update(c.tests)
        missed_units = [u for c in asked if not responses[c.id] for u in c.tests if u not in p.mastered]
        if tier.always:
            continue
        if len(read) / len(asked) >= PASS:
            p.mastered.update(u for u in tier.inventory if u not in missed_units)
            p.reached_tier = tier.number
            p.level = max(p.level, tier.level_if_passed)
            if tier.level_if_passed == SENTENCE_LEVEL and times_ms:
                taken = sorted(times_ms[c.id] for c in read if c.id in times_ms)
                if taken and taken[len(taken) // 2] <= QUICK_SENTENCE_MS:  # median sentence was quick
                    p.level = min(MAX_PLACED, p.level + 1)
            missed.extend(missed_units)
        else:
            missed.extend(missed_units)
            stopped = True

    # Practise first what unlocks the most words: missed units, topped up from the
    # teaching order (a child with letters but no vowel signs gets ा, not another letter).
    from athena.mastery import UnitState
    from athena.progression import next_units, unlock_value

    known = frozenset(p.mastered)
    from athena.progression import STARTER_UNTIL, readable_count

    if readable_count(language, known) < STARTER_UNTIL:
        # Too few readable words for missed-card ranking to mean much: use the starter order.
        p.practicing = next_units(language, {u: UnitState("mastered") for u in p.mastered}, k=MAX_PRACTICING)
        return p
    pool = [u for u in dict.fromkeys(missed) if u not in p.mastered]
    units = {u: UnitState("mastered") for u in p.mastered}
    pool += [u for u in next_units(language, units, k=MAX_PRACTICING) if u not in pool]
    if not pool:  # read nothing and nothing unlocks yet: start at the very beginning
        pool = list(next(t for t in tiers if t.kind == "read").inventory)
    value = {u: unlock_value(language, known, u) for u in pool}
    if not p.mastered or not any(value.values()):  # knows nothing yet: begin at the beginning (अ आ / s a)
        pool = [u for u in next(t for t in tiers if t.kind == "read").inventory if u not in p.mastered] or pool
    else:
        # Letters the child already finds by sound are the quickest to learn to read.
        pool.sort(key=lambda u: (u in p.recognized and u not in p.mastered, value.get(u, 0)), reverse=True)
    p.practicing = pool[:MAX_PRACTICING]
    return p
