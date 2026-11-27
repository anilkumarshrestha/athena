"""Planner theme resolution: offline, no model calls."""

from athena.agents.planner import THEMES, _resolve, plan
from athena.presets import preset

GOAT = next(t for t in THEMES if "goat" in t.text)
KITE = next(t for t in THEMES if "kite" in t.text)


def test_unreadable_natural_word_swapped_for_readable_one():
    lang, m = preset("ne_mid")  # no conjuncts: बाख्रा (ख्र) is unreadable, खसी is fine
    ok, use, avoid = _resolve(GOAT, lang, m)
    assert ok and use == ["खसी"] and avoid == ["बाख्रा"]


def test_theme_with_no_readable_key_word_is_never_picked():
    lang, m = preset("ne_mid")  # चङ्गा needs ङ्ग
    assert not _resolve(KITE, lang, m)[0]
    assert all(plan(lang, m, "राम", seed=s).theme != KITE.text for s in range(40))


def test_a_beginner_has_several_themes_to_choose_from():
    """English Sita (s a t p i n m d sh) once had ONE readable theme, so every story was dad + pan."""
    from athena.agents.planner import readable_themes

    sita = frozenset("g:" + x for x in "a d i m n p s sh t".split()) | {"w:a", "w:the"}
    assert len(readable_themes("en", sita)) >= 5


def test_every_theme_has_a_tile_with_a_picture():
    from athena.agents.picture import concrete_noun
    from athena.agents.planner import THEME_TILES, THEMES

    for t in THEMES:
        noun = THEME_TILES[t.text][2]
        assert concrete_noun("ne", noun) == noun, t.text


def test_big_banks_keep_common_story_words_and_stories_get_a_plot():
    """2026-11-27: sampled banks lost "the/and/looks", and stories had no plot."""
    from athena.agents.planner import EN_STORY_WORDS, PLOTS, plan
    from athena.presets import preset

    _, mastery = preset("en_p3")
    p = plan("en", mastery, "Sita", seed=3, level=2)
    assert {"the", "and", "looks"} <= set(p.word_bank) & EN_STORY_WORDS
    assert len(p.plot.split(" | ")) == 3 and set(p.plot.split(" | ")) <= set(PLOTS)
    assert not set(p.revisit_words) & EN_STORY_WORDS
    assert plan("en", mastery, "Sita", seed=3, level=1).plot == ""
