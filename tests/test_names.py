"""English name first: the Nepali spelling is suggested, checked by code, and cached."""

import pytest
from fastapi.testclient import TestClient

import athena.api as api
import athena.names as names


@pytest.fixture
def ask(monkeypatch, tmp_path):
    monkeypatch.setattr(names, "CACHE", tmp_path)
    calls: list[str] = []

    def set_reply(reply: str | Exception):
        def fake(name_en: str) -> str:
            calls.append(name_en)
            if isinstance(reply, Exception):
                raise reply
            return reply

        monkeypatch.setattr(names, "_ask", fake)
        return calls

    return set_reply


def test_suggests_the_nepali_spelling_and_caches_it(ask):
    calls = ask("सीता")
    c = TestClient(api.app)
    assert c.get("/api/name/nepali", params={"en": "Sita"}).json() == {"ne": "सीता"}
    assert c.get("/api/name/nepali", params={"en": "sita"}).json() == {"ne": "सीता"}
    assert calls == ["Sita"]  # the second ask came from the cache


@pytest.mark.parametrize("reply", ["Sita", "सीता 2", "", "सी" * 15])
def test_a_bad_model_spelling_is_no_suggestion(ask, reply):
    ask(reply)
    assert names.to_nepali("Sita") == ""


def test_only_an_english_first_name_is_asked(ask):
    ask("सीता")
    c = TestClient(api.app)
    for bad in ["", "Sita1", "सीता", "x" * 21, "<b>"]:
        assert c.get("/api/name/nepali", params={"en": bad}).status_code == 422


def test_model_down_is_503_and_not_cached(ask):
    ask(RuntimeError("down"))
    c = TestClient(api.app)
    assert c.get("/api/name/nepali", params={"en": "Rita"}).status_code == 503
    ask("रीता")
    assert c.get("/api/name/nepali", params={"en": "Rita"}).json() == {"ne": "रीता"}
