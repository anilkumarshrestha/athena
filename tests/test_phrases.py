"""Spoken child instructions (athena/phrases.py): fixed lines only, the same lines the screens show,
and a child's name stays inside their family."""

from pathlib import Path

from athena import phrases

FRONTEND = Path(__file__).resolve().parent.parent / "frontend" / "src"
SPOKEN_ONLY = {"clap_intro", "your_turn", "read_turn",  # read_turn: said after "read to me", the mic pulses
                # demo narration in Clap the word, not shown as text
               "quest_locked"}  # a tapped locked stop: said, with a wiggle


def test_both_languages_have_the_same_lines():
    assert phrases.CHILD["ne"].keys() == phrases.CHILD["en"].keys()


def test_every_spoken_line_is_the_text_on_screen():
    """Voice and text must say the same thing: each line appears verbatim in the frontend."""
    source = "\n".join(p.read_text(encoding="utf-8") for p in FRONTEND.rglob("*.tsx"))
    missing = [(lang, key, text) for lang, lines in phrases.CHILD.items() for key, text in lines.items()
               if key not in SPOKEN_ONLY and text not in source]
    assert missing == []


def test_level_up_lines_are_a_fixed_set():
    assert phrases.level_up("ne", 5) == "तह ५ पुग्यौ!"
    assert phrases.level_up("en", 10) == "You reached Level 10!"


def _client(monkeypatch):
    from fastapi.testclient import TestClient

    import athena.api as api

    spoken = []
    monkeypatch.setattr(api.tts, "speak_word", lambda lang, text: spoken.append((lang, text)) or b"RIFF")
    return TestClient(api.app), spoken


def test_phrase_endpoint_speaks_only_table_lines(monkeypatch):
    c, spoken = _client(monkeypatch)
    assert c.get("/api/phrase/ne/which_story").status_code == 200
    assert spoken == [("ne", "आज कुन कथा पढ्ने?")]
    assert c.get("/api/phrase/en/anything at all").status_code == 404
    assert c.get("/api/phrase/en/level_up?n=4").status_code == 200
    assert spoken[-1] == ("en", "You reached Level 4!")
    assert c.get("/api/phrase/en/level_up?n=11").status_code == 422
    assert c.get("/api/phrase/en/level_up").status_code == 422
    assert c.get("/api/phrase/ne/my_answer?n=7").status_code == 200
    assert spoken[-1] == ("ne", "मेरो उत्तर: ७। ठीक हो?")
    assert c.get("/api/phrase/en/my_answer?n=41").status_code == 422


def test_reworded_phrase_reaches_a_browser_that_cached_the_old_one(monkeypatch):
    import athena.api as api

    c, spoken = _client(monkeypatch)
    first = c.get("/api/phrase/ne/which_story")
    assert "no-cache" in first.headers["cache-control"]
    etag = first.headers["etag"]
    assert c.get("/api/phrase/ne/which_story", headers={"If-None-Match": etag}).status_code == 304
    assert len(spoken) == 1  # unchanged: no TTS, no body
    monkeypatch.setitem(api.PHRASES["ne"], "which_story", "नयाँ शब्द?")
    again = c.get("/api/phrase/ne/which_story", headers={"If-None-Match": etag})
    assert again.status_code == 200 and again.headers["etag"] != etag
    assert spoken[-1] == ("ne", "नयाँ शब्द?")


def test_learner_phrase_uses_their_name_and_buddy_only_in_their_family(monkeypatch, own):
    from fastapi.testclient import TestClient

    from athena.store import store

    c, spoken = _client(monkeypatch)
    learner = store.get_learner("sita")
    own(c, learner)
    assert c.get(f"/api/learners/{learner.id}/phrase/ne/greet").status_code == 200
    assert spoken[-1] == ("ne", f"नमस्ते {learner.name['ne']}! पढ्न तयार हुनुहुन्छ?")
    r = c.get(f"/api/learners/{learner.id}/phrase/en/teach_first")
    assert r.status_code == 200 and r.headers["cache-control"].startswith("private")
    assert c.get(f"/api/learners/{learner.id}/phrase/en/nope").status_code == 404
    assert c.get(f"/api/learners/{learner.id}/phrase/ne/tomorrow").status_code == 404  # no false promise

    import athena.api as api

    stranger = TestClient(api.app)  # another family: the child's name is not theirs to hear
    assert stranger.get(f"/api/learners/{learner.id}/phrase/en/greet").status_code == 404
