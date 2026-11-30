"""Stories must make sense (pilot 2026-11-23: some stories were random words)."""

from athena import coherence, review
from athena import generate as g
from athena.agents import writer
from athena.agents.planner import plan
from athena.fallback import template_story
from athena.lexicon import decodable_words, verifier_for
from athena.models import StoryDraft, Usage
from athena.presets import preset

def _verdict(sense: bool, why: str, safe: bool = True):
    return review._Verdict(safe=safe, safe_reason="", makes_sense=sense, sense_reason=why)


NONSENSE = StoryDraft(title="सीता", sentences=["सीता घर गइन्।", "बाबा घर आउनुभयो।"], scene="x")
GOOD = StoryDraft(title="सीता", sentences=["सीता घर गइन्।", "सीता खुसी भइन्।"], scene="x")


def test_a_story_that_does_not_make_sense_is_sent_back_with_the_reason(monkeypatch):
    drafts = iter([NONSENSE, GOOD])
    seen = []
    monkeypatch.setattr(writer, "write", lambda p, f=None, t=None: (seen.append(f) or next(drafts), "p", Usage(), 5))
    monkeypatch.setattr(review, "_model_review", lambda lang, title, s, *_: _verdict(s != NONSENSE.sentences, "sentences do not connect"))
    lang, m = preset("ne_basic")
    r = g.generate(plan(lang, m, "सीता", seed=1, level=2), log=False, check_safety=False)
    assert r.outcome == "regenerated" and r.sentences == GOOD.sentences
    assert any("does not make sense" in v.reason for v in seen[1])  # the reason went back to the writer


def test_nonsense_every_time_is_never_shipped(monkeypatch):
    monkeypatch.setattr(writer, "write", lambda p, f=None, t=None: (NONSENSE, "p", Usage(), 5))
    monkeypatch.setattr(review, "_model_review", lambda lang, title, s, *_: _verdict(s != NONSENSE.sentences, "no"))
    lang, m = preset("ne_basic")
    r = g.generate(plan(lang, m, "सीता", seed=1, level=2), log=False, check_safety=False)
    assert r.sentences != NONSENSE.sentences and r.outcome in ("template", "wordlist")
    assert r.final_violation_count == 0


def test_the_judge_fails_open(monkeypatch):
    def boom(*a):
        raise RuntimeError("quota")
    monkeypatch.setattr(review, "_model_review", boom)
    assert coherence.check("ne", "t", ["a"], "x")[0] is True  # sense fails open
    assert review.review("ne", "t", ["a"]).safe is False  # safety fails closed


def test_one_review_call_serves_safety_and_sense(monkeypatch):
    calls = []
    monkeypatch.setattr(review, "_model_review", lambda *a: calls.append(a) or _verdict(True, ""))
    monkeypatch.setattr(writer, "write", lambda p, f=None, t=None: (GOOD, "p", Usage(), 5))
    lang, m = preset("ne_basic")
    r = g.generate(plan(lang, m, "सीता", seed=1, level=2), log=False)  # safety on
    assert len(calls) == 1 and r.safety["safe"] and r.outcome == "first_pass"


def test_a_review_error_never_ships_the_draft(monkeypatch):
    def boom(*a):
        raise RuntimeError("quota")
    monkeypatch.setattr(review, "_model_review", boom)
    monkeypatch.setattr(writer, "write", lambda p, f=None, t=None: (GOOD, "p", Usage(), 5))
    lang, m = preset("ne_basic")
    r = g.generate(plan(lang, m, "सीता", seed=1, level=2), log=False)
    assert r.safety["replaced"] and r.sentences != GOOD.sentences  # fail closed, like the old screen


def test_templates_keep_one_subject():
    lang, m = preset("ne_mid")
    v = verifier_for(lang, m)
    import random
    for seed in range(5):
        title, sentences = template_story(lang, v, decodable_words(lang, m), ["बिरालो"], random.Random(seed))
        cast = title.split(" र ")
        assert sentences and len(cast) <= 2 and "बिरालो" in cast  # the theme's animal, plus at most one person
        assert all(any(c in s for c in cast) for s in sentences)  # every sentence is about them
