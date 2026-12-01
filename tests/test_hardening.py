"""Before the finale: rate limits see the real caller, a long-lived instance stays small,
and a cold start reads only what it needs."""

import os
import time

import pytest
from starlette.requests import Request

from athena import diskcache, family
from athena.ratelimit import RateLimit
from tests.test_firestore_store import FakeDB, _child


def _req(xff: str | None, host: str = "169.254.1.1") -> Request:
    headers = [(b"x-forwarded-for", xff.encode())] if xff is not None else []
    return Request({"type": "http", "headers": headers, "client": (host, 4242)})


def test_client_ip_is_what_cloud_run_appended_not_what_the_client_wrote():
    assert RateLimit.client_ip(_req("203.0.113.7")) == "203.0.113.7"
    assert RateLimit.client_ip(_req("1.2.3.4, 203.0.113.7")) == "203.0.113.7"  # made-up first entry ignored
    assert RateLimit.client_ip(_req(None, "127.0.0.1")) == "127.0.0.1"  # local run: no proxy


def test_client_ip_behind_a_second_proxy(monkeypatch):
    from athena.config import settings

    monkeypatch.setattr(settings(), "proxy_hops", 2)
    assert RateLimit.client_ip(_req("1.2.3.4, 203.0.113.7, 35.191.0.1")) == "203.0.113.7"
    assert RateLimit.client_ip(_req("203.0.113.7")) == "203.0.113.7"  # fewer entries than hops


def test_a_new_made_up_address_per_request_does_not_escape_the_limit():
    from fastapi import HTTPException

    limit = RateLimit(per_ip=3, global_=100)
    for i in range(3):
        limit(_req(f"10.0.0.{i}, 203.0.113.7"))
    with pytest.raises(HTTPException) as e:
        limit(_req("10.0.0.99, 203.0.113.7"))
    assert e.value.status_code == 429


def test_health_shows_the_address_rate_limits_count():
    from fastapi.testclient import TestClient

    import athena.api as api

    r = TestClient(api.app).get("/api/health", headers={"X-Forwarded-For": "1.2.3.4, 203.0.113.7"})
    assert r.json() == {"ok": True, "client": "203.0.113.7"}


def test_trim_drops_the_oldest_files_until_they_fit(tmp_path):
    tts, timings = tmp_path / "tts", tmp_path / "tts" / "timings"
    timings.mkdir(parents=True)
    now = time.time()
    for i, d in enumerate([tts, tts, timings, tts]):
        p = d / f"f{i}.bin"
        p.write_bytes(b"x" * 100)
        os.utime(p, (now - 100 + i, now - 100 + i))  # f0 oldest ... f3 newest
    freed = diskcache.trim([tts, timings], 250)  # nested folder listed too: each file once
    assert freed == 200
    assert sorted(p.name for p in tmp_path.rglob("*.bin")) == ["f2.bin", "f3.bin"]
    assert diskcache.trim([tts], 10_000) == 0  # under budget: nothing


def test_housekeeping_forgets_old_rounds_stories_and_caches(monkeypatch):
    import athena.api as api
    from athena.agents import coach
    from athena.store import MemoryStore, new_learner
    from tests.test_prefetch import fake_result

    st = MemoryStore()
    x = new_learner("सीता", "Sita", {}, "beginner")
    old = st.add_story(x.id, "ne", fake_result(x, ["सीता घर गइन्।"]))
    old.created_at -= 2 * 86400
    fresh = st.add_story(x.id, "ne", fake_result(x, ["सीता घर गइन्।"]))
    monkeypatch.setattr(api, "store", st)
    now = time.time()
    monkeypatch.setitem(api._teach, "x-old", {"at": now - 3 * 3600})
    monkeypatch.setitem(api._teach, "x-new", {"at": now})
    monkeypatch.setitem(api._prefetch, ("x", "ne"), (now - 2 * api.PREFETCH_TTL_S, None))
    monkeypatch.setitem(coach._cache, ("x", "ne", "2000-01-01"), ([], []))
    trimmed = []
    monkeypatch.setattr(diskcache, "trim", lambda dirs, max_bytes: trimmed.append(max_bytes))  # never the real caches

    api._housekeep(now)
    assert set(st.stories) == {fresh.id}
    assert "x-old" not in api._teach and "x-new" in api._teach
    assert ("x", "ne") not in api._prefetch
    assert ("x", "ne", "2000-01-01") not in coach._cache
    assert trimmed == [300_000_000]


def test_cold_start_reads_only_the_demo_templates():
    from athena.firestore_store import FirestoreStore

    db = FakeDB()
    seed = FirestoreStore(db, "t_")
    seed.load()
    demo = _child(family.DEMO, "Leo")
    someone = _child(family.new_id(), "Ram")
    seed.put_learner(demo)
    seed.put_learner(someone)

    cold = FirestoreStore(db, "t_")
    assert cold.load() is True
    assert set(cold.learners) == {demo.id}  # not every family that ever tried the demo
    token = family.current.set(someone.family)
    try:
        assert cold.get_learner(someone.id).name["en"] == "Ram"  # the rest on demand
    finally:
        family.current.reset(token)
    assert FirestoreStore(FakeDB(), "t_").load() is False  # empty database
