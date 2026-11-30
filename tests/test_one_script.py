"""One script per story (pilot 2026-11-23: "Leoसंग" in an English story and maths problem)."""

from athena.agents.writer import build_prompt, name_endings
from athena.lexicon import verifier_for
from athena.models import StoryPlan
from athena.presets import preset


def _plan(language: str, name: str) -> StoryPlan:
    _, mastery = preset("en_p2" if language == "en" else "ne_mid")
    return StoryPlan(language=language, learner_name=name, mastery=sorted(mastery), level=1, theme="a cat",
                     target_units=[], word_bank=["sat"])


def test_nepali_letters_never_pass_in_english():
    _, m = preset("en_p2")
    v = verifier_for("en", m, frozenset({"Leo"}))
    assert v.verify("Leo sat.").ok
    bad = v.verify("Leoसंग sat.")
    assert not bad.ok and any("not English" in x.reason for x in bad.violations)


def test_a_latin_name_is_not_exempt_in_nepali_but_nepali_case_endings_are():
    _, m = preset("ne_mid")
    v = verifier_for("ne", m, frozenset({"सीता", "Leo"}))
    assert v.verify("सीताको").ok and v.verify("सीतासँग").ok and v.verify("सीतासंग").ok
    assert not v.verify("Leo").ok and not v.verify("Leoसंग").ok


def test_english_prompts_carry_no_nepali_case_endings():
    assert "सँग" not in name_endings("en", "Leo") and "सँग" in name_endings("ne", "सीता")
    prompt = build_prompt(_plan("en", "Leo"))
    assert "Leoसँग" not in prompt and "Leoले" not in prompt
