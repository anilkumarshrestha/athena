"""'Read to me' one part at a time (2026-11-29: a long story waited for every sentence first)."""


def _no_tts(monkeypatch):
    import athena.narration as narration

    monkeypatch.setattr(narration, "speak_word", lambda lang, text: b"")
    monkeypatch.setattr(narration, "_timings", lambda lang, sentence, wav: [(0.1 * i, 0.1 * i + 0.1) for i in range(20)])
    monkeypatch.setattr(narration, "TIMING_CACHE", narration.TIMING_CACHE.parent / "_test_timings_unused")
    return narration


def test_parts_carry_the_whole_storys_word_indices(monkeypatch, tmp_path):
    narration = _no_tts(monkeypatch)
    monkeypatch.setattr(narration, "TIMING_CACHE", tmp_path)
    sentences = ["Sam has a cat.", "The cat naps."]
    assert narration.part_count(sentences, "Sam") == 3 and narration.part_count(sentences, "") == 2
    intro = narration.narrate_part("en", sentences, "Sam", 0)
    second = narration.narrate_part("en", sentences, "Sam", 2)
    assert intro["words"] == [] and [w["index"] for w in second["words"]] == [4, 5, 6]
    assert [p["text"] for p in narration.narrate("en", sentences, "Sam")][1:] == sentences  # parallel, in order


def test_part_endpoint_is_family_private_and_bounded(own, monkeypatch, tmp_path):
    from fastapi.testclient import TestClient

    import athena.api as api
    from athena.store import store
    from tests.test_prefetch import fake_result

    narration = _no_tts(monkeypatch)
    monkeypatch.setattr(narration, "TIMING_CACHE", tmp_path)
    c = TestClient(api.app)
    learner = store.get_learner("sita")
    own(c, learner)
    story = store.add_story(learner.id, "ne", fake_result(learner, ["सीता घर गइन्।", "सीता खुसी भइन्।"]))
    n = narration.part_count(story.result.sentences, story.result.title)
    assert c.get(f"/api/stories/{story.id}/narration/{n - 1}").status_code == 200
    assert c.get(f"/api/stories/{story.id}/narration/{n}").status_code == 404
    assert TestClient(api.app).get(f"/api/stories/{story.id}/narration/0").status_code == 404
