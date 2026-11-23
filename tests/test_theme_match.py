"""The story is about the theme the child picked (pilot 2026-11-23: picked mango, got plum)."""

from athena.agents.planner import _resolve, plan, readable_themes
from athena.presets import preset
from athena.profile import personal_themes


def _mango():
    return next(t for t in personal_themes(None, "mango") if "mango" in t.text)


def test_english_mango_theme_uses_the_word_mango_when_readable():
    _, m = preset("en_p3")
    ok, use, _avoid = _resolve(_mango(), "en", m)
    assert ok and use[0].startswith("mango")


def test_a_theme_without_readable_words_is_not_offered():
    _, m = preset("en_satpin")  # no "ng": mango can't be read yet
    ok, use, _ = _resolve(_mango(), "en", m)
    assert not ok and use == []
    assert _mango() not in readable_themes("en", m, [_mango()])


def test_a_picked_theme_that_became_unreadable_is_swapped_not_written_around():
    _, m = preset("ne_early")  # no ँ: आँप can't be read
    p = plan("ne", m, "सीता", theme=_mango().text, personal=[_mango()], seed=1)
    assert "mango" not in p.theme and "आँप" not in p.avoid_words
