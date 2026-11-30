"""Where a child starts (pilot 2026-11-23: class 2-3 children found everything too easy)."""

import random

from athena.diagnostic import diagnostic, place
from athena.maths import LEVELS as MATHS_LEVELS, pick
from athena.progression import LEVELS
from athena.start import start_levels


def test_age_is_a_floor_and_placement_raises_it():
    assert start_levels(1, "9") == (3, 3)  # a weak letter game never puts a 9-year-old on size 1
    assert start_levels(1, "8") == (2, 3)
    assert start_levels(1, "7") == (1, 2)
    assert start_levels(5, "7") == (5, 4)  # a strong reader starts high whatever the age
    assert start_levels(1, None) == (1, 1)


def test_a_child_who_reads_sentences_quickly_starts_at_size_five():
    for lang in ("ne", "en"):
        tiers = diagnostic(lang, seed=2)
        everything = {c.id: True for t in tiers for c in t.cards}
        assert place(lang, tiers, everything).level == 4  # sentences read
        quick = {c.id: 3000 for t in tiers for c in t.cards}
        assert place(lang, tiers, everything, quick).level == 5


def test_one_slip_on_a_word_tier_still_passes_it():
    tiers = diagnostic("en", seed=4)
    words = next(t for t in tiers if t.name == "short words")
    assert len(words.cards) == 5
    responses = {c.id: True for t in tiers if t.number < words.number for c in t.cards}
    responses |= {c.id: i != 0 for i, c in enumerate(words.cards)}  # first card missed: 4/5
    assert place("en", tiers, responses).level >= 2


def test_bigger_story_sizes_and_maths_levels_exist():
    assert max(LEVELS) == 6 and LEVELS[6].sentences[1] >= 10
    rng = random.Random(1)
    for _ in range(50):
        a, b, op, _noun = pick("en", 5, {"cats"}, rng)
        answer = a + b if op == "+" else a - b
        assert 0 < answer <= MATHS_LEVELS[5][0] and a <= MATHS_LEVELS[5][0]


def test_teach_the_cat_grows_with_the_reader():
    from athena.teach import en_changes, ne_changes, size_for

    assert size_for(1) == (2, 4) and size_for(5) == (4, 8)
    assert any(k == "vowel_team" for _, k, _ in en_changes("rain", subtle=True))
    assert not any(k == "vowel_team" for _, k, _ in en_changes("rain"))
    assert ("कौ", "vowel_sign", "ो") in [(w, k, u) for w, k, u in ne_changes("को", subtle=True)] or \
        any(u == "ो" for _, _, u in ne_changes("घोडा", subtle=True))


def test_clap_words_get_longer_for_stronger_readers():
    from athena.clap import round_words
    from athena.presets import preset

    _, m = preset("ne_mid")
    easy = round_words("ne", m, random.Random(1))
    hard = round_words("ne", m, random.Random(1), story_size=4)
    assert sum(len(w["beats"]) for w in hard) > sum(len(w["beats"]) for w in easy)


def test_story_size_is_capped_by_readable_words():
    from athena.progression import size_cap

    assert size_cap("ne", 64) == 2 and size_cap("ne", 175) == 3 and size_cap("ne", 266) == 6
    assert size_cap("en", 40) == 2 and size_cap("en", 501) == 3 and size_cap("en", 971) == 6
