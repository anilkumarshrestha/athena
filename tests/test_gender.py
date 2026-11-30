"""The child's recorded gender reaches every story (pilot 2026-11-23: a girl was called "him")."""

from athena.agents.writer import build_prompt, pronoun_rule
from athena.models import StoryPlan
from athena import review


def test_english_pronouns_follow_the_childs_gender():
    assert "she / her" in pronoun_rule("en", "Sita", "girl") and "him" not in pronoun_rule("en", "Sita", "girl").split("use only")[1]
    assert "he / him / his" in pronoun_rule("en", "Ram", "boy")
    assert "repeat the name" in pronoun_rule("en", "Kim", "unspecified")
    # can't read "she" yet: the name, not a wrong pronoun
    assert "repeat the name Sita" in pronoun_rule("en", "Sita", "girl", ["sat", "on", "a", "mat"])
    assert pronoun_rule("ne", "सीता", "girl") == ""  # Nepali agreement is in the Nepali grammar rules


def test_the_story_prompt_and_the_review_both_know_the_gender():
    plan = StoryPlan(language="en", learner_name="Sita", theme="a cat", target_units=[], level=2,
                     child_gender="girl", word_bank=["she", "her", "sat"], mastery=[])
    assert "Sita is a GIRL" in build_prompt(plan)
    assert "Sita is a girl" in review.prompt("en", "Sita", ["Sita sat."], "Sita", "girl")
    assert "गइन्" in review.prompt("ne", "सीता", ["सीता गइन्।"], "सीता", "girl")
