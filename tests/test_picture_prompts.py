"""Pictures match the words and the child (feedback 2026-12-01)."""

from athena.agents.illustrator import build_prompt
from athena.agents.picture import picture_prompt


def test_story_picture_draws_a_girl_for_a_girl():
    p = build_prompt("सीता र खसी", "girl")
    assert "GIRL" in p and "never a boy" in p


def test_story_picture_draws_a_boy_for_a_boy():
    assert "BOY" in build_prompt("राम र खसी", "boy")


def test_story_picture_says_nothing_when_gender_not_given():
    p = build_prompt("a lost goat")
    assert "GIRL" not in p and "BOY" not in p


def test_cat_picture_is_never_a_tiger():
    for lang, word in (("ne", "बिरालो"), ("en", "cat")):
        p = picture_prompt(lang, word)
        assert "house cat" in p and "never a tiger" in p


def test_plain_word_keeps_the_old_prompt():
    assert "(" not in picture_prompt("ne", "केरा").split("names")[0]
