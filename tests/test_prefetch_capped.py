"""A prepared story is used when the child's story size is capped by readable words
(regression 2026-11-23: comparing with the stored size threw every one away)."""

import time
from concurrent.futures import Future


def test_capped_child_gets_the_prepared_story(monkeypatch):
    import athena.api as api
    from athena import generate as g
    from athena.agents import writer
    from athena.agents.planner import plan
    from athena.models import StoryDraft, Usage
    from athena.store import store

    learner = store.get_learner("sita")
    monkeypatch.setattr(learner, "level", {**learner.level, "ne": 6})  # stored size above the cap
    monkeypatch.setattr(api, "size_cap", lambda lang, words: 2)  # e.g. few readable words
    size = api.effective_size(learner, "ne")
    assert size == 2
    draft = StoryDraft(title="सीता", sentences=["सीता घर गइन्।", "सीता खुसी भइन्।"], scene="x")
    monkeypatch.setattr(writer, "write", lambda p, f=None, t=None: (draft, "p", Usage(), 5))
    p = plan("ne", api.allowed(learner.units["ne"]), "सीता", seed=1, level=size)
    result = g.generate(p, log=False, check_safety=False)
    image: Future = Future()
    image.set_result(None)
    ready: Future = Future()
    ready.set_result((result, image))
    monkeypatch.setitem(api._prefetch, (learner.id, "ne"), (time.time(), ready))
    assert api._take_prefetched(learner, "ne") is not None
