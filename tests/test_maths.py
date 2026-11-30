"""Maths problems: code picks numbers and computes the answer; drafts are checked. Offline."""

import random

from athena.lexicon import verifier_for
from athena.maths import DIGITS, LEVELS, Problem, _check, numbers_in, pick, to_ne


def test_devanagari_digits_round_trip():
    assert to_ne(12) == "१२" and numbers_in("सीतासँग ३ केरा, २ थप") == [3, 2]


def test_pick_respects_level_limits():
    rng = random.Random(0)
    for level, (top, ops) in LEVELS.items():
        for _ in range(200):
            a, b, op, _ = pick("ne", level, {"केरा"}, rng)
            assert op in ops
            if op == "×":
                assert 2 <= b <= 5 and 2 <= a <= 10 and a * b <= top
            else:
                assert (a + b <= top) if op == "+" else (0 < a - b and a <= top)


def test_answer_is_computed_by_code():
    assert Problem("ne", 3, 2, "+", "केरा").answer == 5
    assert Problem("ne", 7, 4, "-", "केरा").answer == 3
    assert Problem("ne", 3, 4, "×", "केरा").answer == 12


def test_check_rejects_wrong_numbers_and_missing_question():
    p = Problem("ne", 3, 2, "+", "केरा")
    v = verifier_for("ne", frozenset({"c:क", "m:े", "c:र", "m:ा"}), DIGITS)
    assert any("numbers" in x for x in _check(p, ["केरा ३ केरा ४"], v))
    assert any("question" in x for x in _check(p, ["केरा ३ केरा २"], v))
    assert _check(p, ["केरा ३", "केरा २ ?"], v) == []


def test_answers_are_spread_not_always_the_top():
    from collections import Counter

    rng = random.Random(1)
    for level, (top, _) in LEVELS.items():
        answers = Counter()
        for _ in range(2000):
            a, b, op, _n = pick("ne", level, {"केरा"}, rng)
            answers[Problem("ne", a, b, op, "").answer] += 1
        assert max(answers.values()) / 2000 < 0.3, (level, answers.most_common(3))


def test_nepali_plural_question_required():
    p = Problem("ne", 1, 3, "+", "किताब")
    v = verifier_for("ne", frozenset({"c:क", "m:ि", "c:त", "m:ा", "c:ब", "c:छ", "c:न", "m:्", "c:अ"}), DIGITS | {"कति", "किताब"})
    assert any("plural" in x for x in _check(p, ["किताब १ किताब ३", "अब कति किताब छ?"], v))
    assert not any("plural" in x for x in _check(p, ["किताब १ किताब ३", "अब कति किताब छन्?"], v))


def test_name_must_be_exact_and_attached():
    from athena.maths import Problem, _name_problems, _ne_templates

    assert _name_problems("सीता", "अब सीतोसँग कति बल छन्?")  # misspelt name
    assert _name_problems("सीता", "सीता का ४ कलम थिए। सीता ले २ कलम दिइन्।")  # detached endings
    assert not _name_problems("सीता", "सीताका ४ कलम थिए। सीताले २ कलम दिइन्। अब कति कलम छन्?")
    # plural possessive: सीताका ३ केरा थिए, never सीताको ३ केरा थिए
    lines = {line for t in _ne_templates(Problem("ne", 3, 2, "+", "केरा"), "सीता", "girl") for line in t}
    assert "सीताका ३ केरा थिए।" in lines and "सीताको ३ केरा थिए।" not in lines


def test_maths_counts_the_childs_favourite_when_readable():
    import random

    from athena.maths import pick

    readable = {"केरा", "बिरालो", "कुकुर"}
    nouns = [pick("ne", 1, readable, random.Random(i), prefer=("बिरालो",))[3] for i in range(100)]
    assert 55 <= nouns.count("बिरालो") <= 90  # mostly the favourite, still some variety
    nouns = [pick("ne", 1, readable, random.Random(i), prefer=("याक",))[3] for i in range(30)]
    assert "याक" not in nouns  # not countable/readable: never forced in


def test_level_6_is_equal_groups_of_things_that_fit_a_plate_or_bag():
    from athena.maths import NE_GROUP_OBJECTS, container

    rng = random.Random(2)
    for _ in range(200):
        a, b, op, noun = pick("ne", 6, {"केरा", "कुकुर", "किताब"}, rng)
        assert op == "×" and noun in NE_GROUP_OBJECTS  # never dogs in a bag
    assert container("ne", "केरा") == "थाल" and container("ne", "किताब") == "झोला"
    assert container("en", "eggs") == "box"


def test_level_6_templates_read_and_check():
    from athena.maths import _ne_templates

    p = Problem("ne", 3, 4, "×", "केरा")
    t = _ne_templates(p, "सीता", "girl")[0]
    assert t == ["सीतासँग ३ वटा थाल छन्।", "हरेक थालमा ४ वटा केरा छन्।", "जम्मा कति केरा छन्?"]
    v = verifier_for("ne", frozenset(), DIGITS)
    assert not any("numbers" in x or "question" in x or "plural" in x for x in _check(p, t, v))


def test_multiplying_mistakes_are_named():
    from athena.maths_progress import mistake_kind

    r = {"a": 3, "b": 4, "op": "×", "answer": 12}
    assert mistake_kind(r, 7) == "wrong_operation"  # added 3 + 4
    assert mistake_kind(r, 8) == "one_group_off" and mistake_kind(r, 16) == "one_group_off"
    assert mistake_kind(r, 11) == "off_by_one" and mistake_kind(r, 20) is None


def test_cat_makes_a_group_slip_for_a_group_slipper():
    from athena.teach import cat_answer

    rng = random.Random(0)
    assert cat_answer(3, 4, "×", {}, 0, rng) == 12  # sometimes right
    assert cat_answer(3, 4, "×", {"one_group_off": 2}, 1, rng) in (8, 16)
    assert cat_answer(3, 4, "×", {"wrong_operation": 2}, 1, rng) == 7
