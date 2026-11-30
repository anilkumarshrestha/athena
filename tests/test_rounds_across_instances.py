"""Maths problems and "teach the cat" rounds answered on more than one Cloud Run instance:
progress comes from the round's history events, and a maths first try counts once."""

from athena import family
from athena.firestore_store import FirestoreStore
from athena.history import History
from tests.test_firestore_store import FakeDB, _child, two  # noqa: F401 - fixture
from tests.test_maths_progress import maths_api  # noqa: F401 - fixture


def test_maths_answer_on_a_stale_instance_is_not_a_second_first_try(maths_api):  # noqa: F811
    client, api, learner = maths_api
    pid = client.post("/api/maths/start", json={"learner_id": learner.id, "language": "ne"}).json()["id"]
    stale = dict(api._maths[pid])  # instance A showed the problem: tries 0 in its memory

    api._maths.clear()  # the first answer lands on instance B
    assert client.post(f"/api/maths/{pid}/answer", json={"answer": 2}).json()["correct"] is False
    assert len(learner.maths["ne"]["recent"]) == 1

    api._maths[pid] = stale  # the second answer lands back on A, whose memory says "no tries yet"
    assert client.post(f"/api/maths/{pid}/answer", json={"answer": 3}).json()["correct"] is True
    assert len(learner.maths["ne"]["recent"]) == 1  # still one first try
    tries = [e["try"] for e in learner_events(api, learner, pid) if e["type"] == "maths_answer"]
    assert tries == [1, 2]


def learner_events(api, learner, pid):
    return api.store.history.round_events(learner.id, pid)


def test_first_try_is_claimed_once_across_instances(two):  # noqa: F811
    _, a, b = two
    assert a.claim_first_try("k1-abc") is True
    assert b.claim_first_try("k1-abc") is False  # the same moment, another instance
    assert a.claim_first_try("k1-abc") is False
    assert b.claim_first_try("k1-other") is True


def test_round_events_are_only_that_round_in_order(two):  # noqa: F811
    _, a, _ = two
    x = _child(family.new_id())
    a.put_learner(x)
    h = a.history
    h.append(x.id, {"type": "maths", "story_id": f"{x.id}-r1", "at": 1.0})
    h.append(x.id, {"type": "maths", "story_id": f"{x.id}-r2", "at": 2.0})
    h.append(x.id, {"type": "maths_answer", "story_id": f"{x.id}-r1", "at": 3.0, "try": 1})
    got = h.round_events(x.id, f"{x.id}-r1")
    assert [e["type"] for e in got] == ["maths", "maths_answer"]


def test_teach_taps_on_two_instances_are_both_found(tmp_path, monkeypatch, own):
    from fastapi.testclient import TestClient

    import athena.api as api
    from athena.store import store

    learner = store.get_learner("sita")
    monkeypatch.setattr(store, "history", History(tmp_path))
    c = TestClient(api.app)
    own(c, learner)
    store.history.append(learner.id, {"type": "story", "story_id": "s1", "at": 1.0, "lang": "ne", "title": "घर",
                                      "sentences": ["सीता घर गइन्।", "टोपी राम्रो छ।"]})
    store.history.append(learner.id, {"type": "reading", "story_id": "s1", "at": 2.0, "words": []})
    t = c.post(f"/api/learners/{learner.id}/teach/ne").json()
    first, second = [m["index"] for m in api._teach[t["id"]]["mistakes"]]
    stale = dict(api._teach[t["id"]])  # instance A: found nothing yet

    api._teach.clear()  # a tap on instance B
    assert c.post(f"/api/teach/{t['id']}/tap", json={"index": first}).json()["left"] == 1

    api._teach[t["id"]] = stale  # the next tap back on A
    r = c.post(f"/api/teach/{t['id']}/tap", json={"index": second}).json()
    assert r["found"] == sorted([first, second]) and r["left"] == 0
    assert c.get(f"/api/teach/{t['id']}/hints").json()["left"] == []
