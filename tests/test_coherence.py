"""Stories must make sense (pilot 2026-11-23: some stories were random words)."""

from athena import coherence
from athena import generate as g
from athena.agents import writer
from athena.agents.planner import plan
from athena.fallback import template_story
from athena.lexicon import decodable_words, verifier_for
from athena.models import StoryDraft, Usage
from athena.presets import preset

NONSENSE = StoryDraft(title="सीता", sentences=["सीता घर गइन्।", "बाबा घर आउनुभयो।"], scene="x")
GOOD = StoryDraft(title="सीता", sentences=["सीता घर गइन्।", "सीता खुसी भइन्।"], scene="x")


def test_a_story_that_does_not_make_sense_is_sent_back_with_the_reason(monkeypatch):
    drafts = iter([NONSENSE, GOOD])
    seen = []
    monkeypatch.setattr(writer, "write", lambda p, f=None, t=None: (seen.append(f) or next(drafts), "p", Usage(), 5))
    monkeypatch.setattr(coherence, "_model_judge", lambda lang, title, s, theme: (s != NONSENSE.sentences, "sentences do not connect"))
    lang, m = preset("ne_basic")
    r = g.generate(plan(lang, m, "सीता", seed=1, level=2), log=False, check_safety=False)
    assert r.outcome == "regenerated" and r.sentences == GOOD.sentences
    assert any("does not make sense" in v.reason for v in seen[1])  # the reason went back to the writer


def test_nonsense_every_time_is_never_shipped(monkeypatch):
    monkeypatch.setattr(writer, "write", lambda p, f=None, t=None: (NONSENSE, "p", Usage(), 5))
    monkeypatch.setattr(coherence, "_model_judge", lambda lang, title, s, theme: (s != NONSENSE.sentences, "no"))
    lang, m = preset("ne_basic")
    r = g.generate(plan(lang, m, "सीता", seed=1, level=2), log=False, check_safety=False)
    assert r.sentences != NONSENSE.sentences and r.outcome in ("template", "wordlist")
    assert r.final_violation_count == 0


def test_the_judge_fails_open(monkeypatch):
    def boom(*a):
        raise RuntimeError("quota")
    monkeypatch.setattr(coherence, "_model_judge", boom)
    assert coherence.check("ne", "t", ["a"], "x")[0] is True


def test_templates_keep_one_subject():
    lang, m = preset("ne_mid")
    v = verifier_for(lang, m)
    import random
    for seed in range(5):
        title, sentences = template_story(lang, v, decodable_words(lang, m), ["बिरालो"], random.Random(seed))
        cast = title.split(" र ")
        assert sentences and len(cast) <= 2 and "बिरालो" in cast  # the theme's animal, plus at most one person
        assert all(any(c in s for c in cast) for s in sentences)  # every sentence is about them
