"""One daily time: what the grown-up picks at onboarding is the time limit (2026-11-23: the
grown-ups page showed "no limit" after a parent had chosen 15 minutes), and any limit up to 240."""

from fastapi.testclient import TestClient


def _new(c, goal: str) -> str:
    return c.post("/api/learners", json={"name_ne": "अनु", "name_en": "Anu", "gender": "girl", "age": "7",
                                         "languages": "ne", "favorite_animal": "goat", "favorite_food": "mango",
                                         "setting": "hills", "buddy": "cat", "daily_goal": goal, "start": "beginner"}).json()["id"]


def test_onboarding_time_is_the_limit_and_parents_can_type_their_own():
    import athena.api as api

    c = TestClient(api.app)
    c.get("/api/family")
    lid = _new(c, "30")
    assert c.get(f"/api/learners/{lid}/dashboard").json()["daily_minutes"] == 30
    assert _new(c, "0") and c.get(f"/api/learners/{_new(c, '0')}/dashboard").json()["daily_minutes"] == 0
    for m in (60, 45, 0):
        assert c.put(f"/api/learners/{lid}/settings", json={"daily_minutes": m}).status_code == 200
        assert c.get(f"/api/learners/{lid}/dashboard").json()["daily_minutes"] == m
    assert c.put(f"/api/learners/{lid}/settings", json={"daily_minutes": 241}).status_code == 422
    assert "read_at" in c.get(f"/api/learners/{lid}").json()
