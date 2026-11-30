"""B2: today's unfinished story comes back when the child returns (no new choice, no new story)."""

import time


def test_current_story_is_todays_unfinished_one_and_family_private(own, monkeypatch):
    from fastapi.testclient import TestClient

    import athena.api as api
    from athena.store import store
    from tests.test_prefetch import fake_result

    c = TestClient(api.app)
    learner = store.get_learner("sita")
    own(c, learner)
    url = f"/api/learners/{learner.id}/current/ne"
    old = store.add_story(learner.id, "ne", fake_result(learner, ["सीता घर गइन्।"]))
    monkeypatch.setattr(old, "created_at", time.time() - 2 * 86400)  # not today
    story = store.add_story(learner.id, "ne", fake_result(learner, ["सीता घर गइन्।"]))
    assert c.get(url).json()["id"] == story.id
    monkeypatch.setattr(story, "changes", [])  # read and closed: nothing to resume
    assert c.get(url).json() is None
    assert TestClient(api.app).get(url).status_code == 404  # another family
