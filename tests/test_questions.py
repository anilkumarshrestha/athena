"""Comprehension questions (UX-G, athena/questions.py): model proposes, code decides."""

import random
from concurrent.futures import Future

from athena import questions
from athena.progression import next_level, understands
from athena.questions import _Q, check, fallback, n_for_age, questions_for

EN = ["Sam had a cat.", "Sam ran to the dog."]


def test_n_for_age():
    assert [n_for_age(a) for a in ("4", "5", "6", "8", "9", "10+", None)] == [1, 1, 2, 2, 3, 3, 2]


def test_a_good_question_passes_and_knows_its_sentence():
    q = check("en", EN, _Q(question="Who did Sam run to?", answer="dog", wrong=["cow", "hen"]), random.Random(1))
    assert q and q.answer == "dog" and sorted(q.options) == ["cow", "dog", "hen"]
    assert q.sentence == 1 and q.pictures == {}  # words by default: no pictures to draw


def test_pictures_only_for_words_the_child_cant_read():
    reads = {"dog", "cow"}.__contains__
    q = check("en", EN, _Q(question="Who did Sam run to?", answer="dog", wrong=["cow", "hen"]), random.Random(1), reads)
    assert q and q.pictures == {"hen": "hen"}
    # can't read it and nothing to picture: the question is dropped
    assert check("en", EN, _Q(question="Who did Sam run to?", answer="dog", wrong=["cow", "zebu"]), random.Random(1), reads) is None


def test_any_story_word_can_be_the_answer_not_only_picturable_ones():
    q = check("en", ["Mia sat on a mat."], _Q(question="Who sat on the mat?", answer="Mia", wrong=["Tom", "Pam"]), random.Random(1))
    assert q and q.answer == "Mia" and q.sentence == 0


def test_nepali_case_endings_still_find_the_answer():
    q = check("ne", ["भालुले मह खायो।"], _Q(question="कसले मह खायो?", answer="भालु", wrong=["बाघ", "बिरालो"]), random.Random(1))
    assert q and q.sentence == 0


def test_answer_not_in_story_or_wrong_ones_in_story_fail():
    rng = random.Random(1)
    assert check("en", EN, _Q(question="What?", answer="cow", wrong=["hen", "fish"]), rng) is None
    assert check("en", EN, _Q(question="What?", answer="dog", wrong=["cat", "hen"]), rng) is None  # cat is in it


def test_mixed_script_fails():
    assert check("en", EN, _Q(question="Who did Sam run to? कुकुर", answer="dog", wrong=["cow", "hen"]), random.Random(1)) is None


def test_fallback_is_pure_code():
    q = fallback("en", EN, random.Random(2))
    assert q and q.source == "fallback" and q.answer in {"cat", "dog"} and len(set(q.options)) == 3
    assert q.pictures == {}


def test_unanswerable_questions_are_dropped(monkeypatch):
    monkeypatch.setattr(questions, "_propose", lambda *a: [_Q(question="Who did Sam run to?", answer="dog", wrong=["cow", "hen"])])
    monkeypatch.setattr(questions, "_answerable", lambda *a: "cow")  # a blind reader disagrees
    out = questions_for("en", "Sam", EN, 1, seed=1)
    assert len(out) == 1 and out[0].source == "fallback"
    monkeypatch.setattr(questions, "_answerable", lambda *a: "dog")
    out = questions_for("en", "Sam", EN, 1, seed=1)
    assert out[0].source == "model" and out[0].answer == "dog"


def test_stories_only_grow_when_understood():
    assert understands([True, False])  # too few answers yet
    assert not understands([False, False, True])
    assert next_level(2, [0.95, 0.95]) == 3
    assert next_level(2, [0.95, 0.95], understood=[False, False, False]) == 2
    assert next_level(2, [0.95, 0.95], understood=[True, True, False]) == 3
    assert next_level(2, [0.2], understood=[True, True, True]) == 1  # decoding still steps down


def test_endpoints_hide_the_answer_and_count_the_first_tap(own, monkeypatch):
    from fastapi.testclient import TestClient

    import athena.api as api
    from athena.store import store

    c = TestClient(api.app)
    learner = store.get_learner("ram")
    monkeypatch.setattr(learner, "understood", {"ne": [], "en": []})
    own(c, learner)
    from tests.test_prefetch import fake_result

    story = store.add_story(learner.id, "en", fake_result(learner, EN))
    q = check("en", EN, _Q(question="Who did Sam run to?", answer="dog", wrong=["cow", "hen"]), random.Random(1))
    f: Future = Future()
    f.set_result([q])
    monkeypatch.setattr(story, "questions", f)

    got = c.get(f"/api/stories/{story.id}/questions").json()
    assert len(got) == 1 and "answer" not in got[0] and {o["word"] for o in got[0]["options"]} == {"cow", "dog", "hen"}
    assert all(set(o) == {"word"} for o in got[0]["options"])  # words only, no pictures
    wrong = c.post(f"/api/stories/{story.id}/questions/0", json={"choice": "cow"}).json()
    assert wrong == {"correct": False, "sentence": 1, "first_try": True}
    right = c.post(f"/api/stories/{story.id}/questions/0", json={"choice": "dog"}).json()
    assert right["correct"] and not right["first_try"]
    assert [ok for _, ok in learner.understood["en"]] == [False]  # only the first tap counts
    assert c.post(f"/api/stories/{story.id}/questions/0", json={"choice": "lion"}).status_code == 404
    assert TestClient(api.app).get(f"/api/stories/{story.id}/questions").status_code == 404  # another family
