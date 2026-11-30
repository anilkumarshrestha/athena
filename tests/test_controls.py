"""Parent content controls: activities on/off, story pictures, themes to avoid."""

from athena.agents.planner import THEMES, plan
from athena.presets import preset


def test_planner_never_picks_an_avoided_theme():
    _, mastery = preset("ne_mid")
    avoid = frozenset(t.text for t in THEMES[1:])  # everything but the first
    themes = {plan("ne", mastery, "सीता", seed=i, avoid=avoid).theme for i in range(20)}
    assert themes == {THEMES[0].text}


def test_controls_api(monkeypatch, own):
    from fastapi.testclient import TestClient

    import athena.api as api
    from athena.store import store

    learner = store.get_learner("sita")
    monkeypatch.setattr(learner, "controls", dict(learner.controls))
    monkeypatch.setattr(store, "save", lambda: None)
    c = TestClient(api.app)
    own(c, learner)
    assert c.put(f"/api/learners/{learner.id}/controls", json={"avoid_themes": ["anything goes"]}).status_code == 422
    t = THEMES[0].text
    r = c.put(f"/api/learners/{learner.id}/controls", json={"maths": False, "teach": False, "pictures": False,
                                                            "avoid_themes": [t]})
    assert r.status_code == 200 and r.json()["controls"]["avoid_themes"] == [t]
    assert c.post("/api/maths/start", json={"learner_id": learner.id, "language": "ne"}).json()["detail"] == "maths_off"
    assert c.post(f"/api/learners/{learner.id}/teach/ne").json()["detail"] == "teach_off"
    assert all(ch["theme"] != t for ch in c.get(f"/api/learners/{learner.id}/choices/ne").json())
    assert len(c.get("/api/themes").json()) == len(THEMES)


def test_pictures_off_wins_over_a_ready_made_shelf_picture(monkeypatch):
    """Demo children read shelf stories that ship with a picture: the parent's switch still wins."""
    from concurrent.futures import Future

    import athena.api as api
    from athena import shelf
    from athena.models import GenerationResult
    from athena.store import store

    learner = store.get_learner("leo")
    monkeypatch.setattr(learner, "controls", {**learner.controls, "pictures": False})
    monkeypatch.setattr(store, "save", lambda: None)
    monkeypatch.setattr(api, "_prespeak", lambda *a, **k: None)
    item = next(i for i in shelf._load("leo", "en") if i.get("image"))
    image: Future = Future()
    image.set_result((b"jpeg", "image/jpeg", None, 0))  # as shelf.take hands it over
    story = api._publish(learner, "en", GenerationResult.model_validate(item["result"]), image)
    assert store.get_story(story.id).image_status == "off" and story.image_id is None


def test_pictures_off_hides_pictures_made_earlier(monkeypatch, own):
    """A story drawn while pictures were on shows no picture once the parent turns them off."""
    from fastapi.testclient import TestClient

    import athena.api as api
    from athena.store import store

    learner = store.get_learner("leo")
    monkeypatch.setattr(learner, "controls", {**learner.controls, "pictures": True})
    monkeypatch.setattr(store, "save", lambda: None)
    monkeypatch.setattr(api, "_prespeak", lambda *a, **k: None)
    from concurrent.futures import Future

    from athena import shelf
    from athena.models import GenerationResult

    item = next(i for i in shelf._load("leo", "en") if i.get("image"))
    image: Future = Future()
    image.set_result((b"jpeg", "image/jpeg", None, 0))
    monkeypatch.setattr(api.media, "save", lambda data, mime: "abc123")
    story = api._publish(learner, "en", GenerationResult.model_validate(item["result"]), image)
    c = TestClient(api.app)
    own(c, learner)
    assert c.get(f"/api/stories/{story.id}").json()["image_url"] == "/api/media/abc123"
    learner.controls["pictures"] = False
    got = c.get(f"/api/stories/{story.id}").json()
    assert got["image_url"] is None and got["image_status"] == "off"
    assert c.get(f"/api/learners/{learner.id}/stories/{story.id}").json()["image_url"] is None
    assert all(h["image_url"] is None for h in c.get(f"/api/learners/{learner.id}/stories").json())
