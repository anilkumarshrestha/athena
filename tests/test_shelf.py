from athena import shelf
from athena.lexicon import verifier_for
from types import SimpleNamespace


def _child(units: list[str]) -> SimpleNamespace:
    return SimpleNamespace(id="x", name={"ne": "अनिल", "en": "Anil"})


def test_readable_story_passes_this_childs_verifier():
    units = "a b c ck d e g i l n o p s ss t u".split()
    v = verifier_for("en", frozenset(units), frozenset({"Anil"}))
    found = shelf.readable(_child(units), "en", v)
    if found is None:  # no shelf story fits these letters: nothing unreadable is served either
        return
    result, image = found
    text = "\n".join([result.title, *result.sentences])
    assert v.verify(text).ok
    assert not any(n in text for n in ("Sita", "Ram", "Leo"))


def test_no_letters_no_story():
    v = verifier_for("en", frozenset({"a"}), frozenset({"Anil"}))
    assert shelf.readable(_child(["a"]), "en", v) is None


def test_english_template_is_sentences_not_a_word_list():
    import random

    from athena.fallback import template_story

    units = frozenset("g:" + x for x in "a b c ck d e g i l n o p s ss t u".split())
    v = verifier_for("en", units, frozenset({"Anil"}))
    title, sentences = template_story("en", v, [], [], random.Random(0), "Anil")
    assert len(sentences) >= 3
    assert all(s.endswith(".") and v.verify(s).ok for s in sentences)


def _sita(learner_id: str) -> SimpleNamespace:
    return SimpleNamespace(id=learner_id, name={"ne": "सीता", "en": "Sita"},
                           profile={"demo_copy": "1", "demo_of": "sita"})


def test_take_skips_stories_the_child_already_read():
    """The next shelf story comes from the child's history, not a counter that restarts at the
    first story on every cold start (one story kept coming back)."""
    titles = [i["result"]["title"] for i in shelf._load("sita", "en")]
    assert len(titles) >= 2
    result, _ = shelf.take(_sita("take-read"), "en", read_titles=[titles[0]])
    assert result.title == titles[1]
    assert shelf.take(_sita("take-all"), "en", read_titles=titles) is None


def test_take_does_not_hand_out_the_same_story_twice_in_one_process():
    child = _sita("take-twice")
    first, _ = shelf.take(child, "en")
    second, _ = shelf.take(child, "en")
    assert first.title != second.title


def _sita_verifier():
    units = frozenset(u for i in shelf._load("sita", "en") for u in i["result"]["plan"]["mastery"])
    return verifier_for("en", units, frozenset({"Sita"}))


def test_readable_prefers_an_unread_story_then_the_one_read_longest_ago():
    v = _sita_verifier()
    child = _sita("readable")
    first, _ = shelf.readable(child, "en", v)
    again, _ = shelf.readable(child, "en", v, read_titles=[first.title])
    assert again.title != first.title  # an unread readable story wins
    # all read: the one read longest ago (history is newest first)
    oldest, _ = shelf.readable(child, "en", v, read_titles=[again.title, first.title])
    assert oldest.title == first.title
    oldest, _ = shelf.readable(child, "en", v, read_titles=[first.title, again.title])
    assert oldest.title == again.title
