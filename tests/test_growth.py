"""Growth for parents (UX_AUDIT P1): read back from what each reading changed; a plan and a calendar."""

from athena.growth import growth, level_of
from athena.mastery import UnitState
from athena.progression import SEQUENCE


def test_growth_is_read_back_from_each_readings_changes():
    order = SEQUENCE["ne"]
    units = {u: UnitState("mastered") for u in order[:30]}
    sessions = [
        {"at": 1_700_000_000, "lang": "ne", "wcpm": 10, "changes": [[order[28], "practicing", "mastered"]]},
        {"at": 1_700_090_000, "lang": "ne", "wcpm": 14, "changes": [[order[29], "practicing", "mastered"]]},
        {"at": 1_700_180_000, "lang": "ne", "wcpm": 22, "changes": [[order[40], "unseen", "practicing"]]},
    ]
    g = growth("ne", units, sessions)
    assert g["start"]["mastered"] == 28 and g["now"]["mastered"] == 30  # two letters learned since
    assert [p["mastered"] for p in g["timeline"]] == [29, 30, 30]
    assert g["speed_start"] == 14 and g["speed_now"] == 14  # medians of 3 readings
    assert g["now"]["level"] == level_of("ne", 30) and g["benchmark"] == 45


def test_timeline_carries_each_days_speed_and_accuracy():
    order = SEQUENCE["en"]
    sessions = [
        {"at": 1_700_000_000, "lang": "en", "wcpm": 10, "accuracy": 0.7, "changes": []},
        {"at": 1_700_000_600, "lang": "en", "wcpm": 20, "accuracy": 0.9, "changes": []},  # same day: median
        {"at": 1_700_200_000, "lang": "en", "changes": []},  # no speed that day (a letters round)
    ]
    t = growth("en", {u: UnitState("mastered") for u in order[:5]}, sessions)["timeline"]
    assert [(p["wcpm"], p["accuracy"]) for p in t] == [(15, 0.8), (None, None)]


def test_a_slip_back_shows_as_one_fewer_then_more():
    order = SEQUENCE["en"]
    units = {u: UnitState("mastered") for u in order[:10]}
    sessions = [{"at": 1_700_000_000, "lang": "en", "wcpm": 0, "changes": [[order[10], "mastered", "practicing"]]}]
    assert growth("en", units, sessions)["start"]["mastered"] == 11  # it was mastered before the slip


def test_plan_and_calendar(own, monkeypatch):
    from fastapi.testclient import TestClient

    import athena.api as api
    from athena.store import store

    c = TestClient(api.app)
    learner = store.get_learner("sita")
    monkeypatch.setattr(learner, "settings", dict(learner.settings))  # restored after the test
    own(c, learner)
    assert c.get(f"/api/learners/{learner.id}/growth/ne").json()["days_per_week"] == 5
    assert c.put(f"/api/learners/{learner.id}/plan", json={"days_per_week": 3, "reading_time": 19 * 60}).status_code == 200
    ics = c.get(f"/api/learners/{learner.id}/plan.ics")
    assert ics.headers["content-type"].startswith("text/calendar")
    assert "RRULE:FREQ=WEEKLY;BYDAY=SU,TU,TH" in ics.text and "T190000" in ics.text and "\r\n" in ics.text
    assert c.put(f"/api/learners/{learner.id}/plan", json={"days_per_week": 8, "reading_time": 0}).status_code == 422
    assert TestClient(api.app).get(f"/api/learners/{learner.id}/plan.ics").status_code == 404  # family only
    ev = c.get(f"/api/learners/{learner.id}/plan/event").json()  # the same plan, for Google Calendar
    assert ev["recurrence"] == ["RRULE:FREQ=WEEKLY;BYDAY=SU,TU,TH"] and ev["start"].endswith("T19:00:00")
    assert ev["id"] == c.get(f"/api/learners/{learner.id}/plan/event").json()["id"]  # stable: re-adding updates
    assert set(ev["id"]) <= set("0123456789abcdefghijklmnopqrstuv")  # Google's base32hex ids
    assert TestClient(api.app).get(f"/api/learners/{learner.id}/plan/event").status_code == 404
