"""Pydantic models at the API / model-output boundary. The verifier core stays stdlib."""

from typing import Literal

from pydantic import BaseModel, Field

Language = Literal["ne", "en"]
Outcome = Literal["first_pass", "regenerated", "pruned", "template", "wordlist"]


class StoryDraft(BaseModel):
    """Writer's structured output."""

    # Filled first (properties are written in this order): the story is planned, then written.
    plan: str = Field(default="", description=(
        "Before writing, in one or two English lines: WHO is in the story (named by name or noun), "
        "WHAT one of them wants or does, WHAT happens in 2-4 steps, and HOW it ends."))
    title: str = Field(description="Short title, 1-4 words, same language as the story.")
    sentences: list[str] = Field(description="3-5 short sentences, one per item.")
    scene: str = Field(description="One English sentence describing the picture for the illustrator.")


class ViolationOut(BaseModel):
    word: str
    word_index: int
    unit: str | None
    reason: str


class Usage(BaseModel):
    model: str = ""
    input_tokens: int = 0
    output_tokens: int = 0
    thinking_tokens: int = 0


class Attempt(BaseModel):
    n: int
    prompt: str
    title: str
    sentences: list[str]
    violations: list[ViolationOut]
    latency_ms: int
    usage: Usage


class StoryPlan(BaseModel):
    language: Language
    learner_name: str
    theme: str
    key_words: list[str] = []  # readable words for the theme's key things
    avoid_words: list[str] = []  # natural words for them the child cannot read yet
    target_units: list[str]
    level: int = 2  # story shape band, athena.progression.LEVELS
    child_gender: str = "unspecified"  # boy | girl | unspecified: verb agreement in Nepali
    word_bank: list[str]
    mastery: list[str]
    revisit_words: list[str] = []  # readable words the child misread recently: spaced practice
    recent_titles: list[str] = []  # the child's last stories in this language: write something new
    friends: list[dict] = []  # [{"name", "gender"}] best friend(s) in this story, named in this language
    plot: str = ""  # three familiar mini-plots, " | "-joined (planner.PLOTS); empty for the smallest stories


class GenerationResult(BaseModel):
    plan: StoryPlan
    attempts: list[Attempt]
    outcome: Outcome
    title: str
    sentences: list[str]
    scene: str
    units_used: list[str]
    first_pass_violations: int
    final_violation_count: int
    total_latency_ms: int
    safety: dict = {}  # {"safe", "stage", "reason", "ms", "replaced"}
