"""A stalled writer call gets a second, parallel call; the first usable draft wins (2026-11-23)."""

import threading
import time

from athena import generate as g
from athena.agents import writer
from athena.agents.planner import plan
from athena.models import StoryDraft, Usage
from athena.presets import preset

GOOD = StoryDraft(title="सीता", sentences=["सीता घर गइन्।", "सीता खुसी भइन्।"], scene="x")


def test_a_slow_writer_call_is_hedged(monkeypatch):
    calls, lock = [], threading.Lock()

    def write(p, f=None, t=None):
        with lock:
            calls.append(1)
            n = len(calls)
        if n == 1:
            time.sleep(1.5)  # the stalled call
        return GOOD, "p", Usage(), 5

    monkeypatch.setattr(writer, "write", write)
    monkeypatch.setattr(g, "HEDGE_S", 0.2)
    lang, m = preset("ne_basic")
    t0 = time.perf_counter()
    r = g.generate(plan(lang, m, "सीता", seed=1, level=2), log=False, check_safety=False)
    assert time.perf_counter() - t0 < 1.2  # did not wait for the stalled call
    assert r.outcome == "first_pass" and r.safety.get("hedged") == 1 and len(calls) == 2


def test_a_fast_writer_call_is_not_hedged(monkeypatch):
    calls = []
    monkeypatch.setattr(writer, "write", lambda p, f=None, t=None: (calls.append(1) or GOOD, "p", Usage(), 5))
    lang, m = preset("ne_basic")
    r = g.generate(plan(lang, m, "सीता", seed=1, level=2), log=False, check_safety=False)
    assert len(calls) == 1 and "hedged" not in r.safety
