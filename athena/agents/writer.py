"""Writer: Gemini drafts the story. It proposes; the verifier decides."""

import time

from google.genai import errors, types
from pydantic import ValidationError

from athena.config import genai_client, settings
from athena.models import StoryDraft, StoryPlan, Usage, ViolationOut
from athena.progression import LEVELS
from athena.retry import with_retry

_LANG = {"ne": "Nepali (Devanagari script)", "en": "simple English"}

_NE_LETTERS = "क ख ग घ ङ च छ ज झ ञ ट ठ ड ढ ण त थ द ध न प फ ब भ म य र ल व श ष स ह अ आ इ ई उ ऊ ए ऐ ओ औ".split()
_NE_SIGNS = "ा ि ी ु ू े ै ो ौ ं ँ ः ्".split()


def name_endings(language: str, name: str) -> str:
    """The case-ending hint, only for Nepali (in English it taught the model to write "Leoसँग")."""
    if language != "ne":
        return " Use it exactly as written, in English letters only."
    return f" Attach Nepali case endings directly: {name}ले, {name}को, {name}लाई, {name}मा, {name}सँग"


def verb_gender_rule(name: str, gender: str) -> str:
    """Nepali verb agreement for a child in the story (the reader, or a friend: plain forms)."""
    return {
        "boy": f"- {name} is a BOY: masculine verbs for him: past \"{name} बजार गयो\", \"{name} खुसी भयो\", \"{name}ले भात खायो\"; present \"{name} भात खान्छ\", \"{name} खेल्छ\". Never गइन्/भइन्/खाइन्/खान्छिन् for him.\n",
        "girl": f"- {name} is a GIRL: feminine verbs for her: past \"{name} बजार गइन्\", \"{name} खुसी भइन्\", \"{name}ले भात खाइन्\"; present \"{name} भात खान्छिन्\", \"{name} खेल्छिन्\". Never गयो/भयो/खायो/खान्छ for her.\n",
    }.get(gender, f"- {name}'s gender is not given: avoid gendered past-tense verbs for {name}; use present tense (\"{name} खुसी छ\", \"{name} बजार जान्छ\").\n")


def friend_lines(plan: StoryPlan) -> str:
    """The child's best friend(s) in this story: always allowed, like the child's own name."""
    out = ""
    for f in plan.friends:
        name = f["name"]
        out += (f"{plan.learner_name}'s best friend: {name} (always allowed; spell it EXACTLY like this."
                f"{name_endings(plan.language, name)}). Put {name} in the story with {plan.learner_name}.\n")
        rule = pronoun_rule(plan.language, name, f.get("gender", "unspecified"), plan.word_bank)
        out += rule + "\n" if rule else ""
    return out


def pronoun_rule(language: str, name: str, gender: str, word_bank: list[str] | None = None) -> str:
    """English pronouns for the child, from their recorded gender (pilot 2026-11-23: a girl was
    called "him"). If the child can't read the right pronoun yet, use the name instead."""
    if language != "en":
        return ""
    bank = {w.lower() for w in word_bank or []}
    words = {"girl": ("she", "her"), "boy": ("he", "him")}.get(gender)
    if not words:
        return f"{name}'s gender is not given: never use he/she/him/her/his for {name}; repeat the name."
    them = " / ".join(words) + (" / his" if gender == "boy" else "")
    readable = not bank or all(w in bank for w in words)
    if readable:
        return f"{name} is a {gender.upper()}: for {name} use only {them}, never the other ones."
    return f"{name} is a {gender.upper()}: {them} are not in the word bank, so repeat the name {name} instead of a pronoun."


def _units_line(plan: StoryPlan) -> str:
    if plan.language == "ne":
        letters = [u[2:] for u in plan.mastery if u.startswith("c:")]
        signs = [u[2:] for u in plan.mastery if u.startswith("m:")]
        conj = [u[2:] for u in plan.mastery if u.startswith("k:")]
        no_letters = [c for c in _NE_LETTERS if c not in letters]
        no_signs = [m for m in _NE_SIGNS if m not in signs]
        return (
            f"ALLOWED letters: {' '.join(letters)}\n"
            f"ALLOWED vowel signs/marks: {' '.join(signs) or '(none)'}\n"
            f"ALLOWED conjuncts: {' '.join(conj) or '(none: never join two consonants)'}\n"
            f"FORBIDDEN letters: {' '.join(no_letters) or '(none)'}\n"
            f"FORBIDDEN vowel signs/marks: {' '.join(no_signs) or '(none)'}\n"
            "Check every word letter by letter before you answer."
        )
    return "Use ONLY words from the word bank. No other words at all, not even small ones."


# How a story is built at each story-size level (progression.LEVELS): growth in story craft,
# not only in length. Examples per language so the model copies the right shape.
STYLE = {
    1: {
        "en": "Story shape (level 1): one character, present tense, one or two sentence patterns repeated with one word changed (\"The cat sits. The cat naps. The cat is glad.\").",
        "ne": "Story shape (level 1): one character, present tense, one or two sentence patterns repeated with one word changed (\"बिरालो सुत्छ। बिरालो खान्छ। बिरालो खुसी छ।\").",
    },
    2: {
        "en": "Story shape (level 2): two characters doing things in order (first, then), and one feeling word at the end.",
        "ne": "Story shape (level 2): two characters doing things in order (पहिले ... अनि ...), and one feeling word at the end (खुसी, रमायो).",
    },
    3: {
        "en": "Story shape (level 3): a tiny plot: a beginning, a small problem, a happy ending. Include one short line of speech in quotes.",
        "ne": "Story shape (level 3): a tiny plot: a beginning, a small problem, a happy ending. Include one short line of speech in quotes (\"आऊ!\" भनिन्).",
    },
    4: {
        "en": "Story shape (level 4, about 7 sentences): a real little story. Introduce the character and place, a problem that matters to them, two things they try, and how it ends. Use \"and\", \"but\", \"so\" to join ideas. One or two lines of speech.",
        "ne": "Story shape (level 4, about 7 sentences): a real little story. Introduce the character and place, a problem that matters to them, two things they try, and how it ends. Join ideas with र, तर, त्यसैले. One or two lines of speech.",
    },
    5: {
        "en": "Story shape (level 5, about 9 sentences): two short parts (a beginning and what happens next), a conversation between two characters, a feeling that changes from start to end, and an ending the child can predict but enjoys.",
        "ne": "Story shape (level 5, about 9 sentences): two short parts, a conversation between two characters, a feeling that changes from start to end (दुखी → खुसी), and a satisfying ending.",
    },
    6: {
        "en": "Story shape (level 6, about 11 sentences): beginning, middle and end. A problem, a wrong first try, help from a friend or family member, a solution, and what the character learned. Vary sentence starts (Then, Soon, At last).",
        "ne": "Story shape (level 6, about 11 sentences): beginning, middle and end. A problem, a first try that does not work, help from a friend or family member, a solution, and what the character learned. Vary how sentences start (अनि, केही बेरपछि, अन्तमा).",
    },
}


# One good story per language at the small sizes, so the model copies a story, not a word list
# (pilot 2026-11-24: 0% of English pilot stories graded logical; most were filler strung together).
EXAMPLES = {
    "en": (
        "Good (every sentence follows; Mum is named before \"she\"):\n"
        "  The Lost Hen / Mum has a red hen. The hen is lost! Mum looks in the shed. "
        "She looks in the pen. The hen is in a box. Mum hugs the hen.\n"
        "Bad (never write like this): Idika and Him / Idika will sit with him. A big brown dog will jog down. "
        "\"I wish it will wag!\" Idika thinks. It digs down in this rich soil.\n"
        "  Why bad: \"him\" is nobody; the dog comes from nowhere; \"jog down\" and \"rich soil\" are there only "
        "for their letters; nothing happens and nothing ends."
    ),
    "ne": (
        "Good (every sentence follows from the one before):\n"
        "  भालु र मह / भालु वनमा गयो। भालुले रुखमा मह देख्यो। भालु रुखमा चढ्यो। भालुले मह खायो। भालु खुसी भयो।\n"
        "Bad: sentences about different things that don't connect, or a word put in only for its letters."
    ),
}


def style_for(level: int, language: str) -> str:
    return STYLE.get(level, STYLE[2])[language if language in ("en", "ne") else "en"]


def build_prompt(plan: StoryPlan, feedback: list[ViolationOut] | None = None) -> str:
    lang = _LANG[plan.language]
    bank_rule = (
        "Prefer words from the word bank. You may use other words ONLY if they are spelled entirely "
        "with the allowed letters, signs and conjuncts below."
        if plan.language == "ne"
        else "Every word in the title and story MUST come from the word bank (case-insensitive)."
    )
    gender_rule = verb_gender_rule(plan.learner_name, plan.child_gender) + "".join(
        verb_gender_rule(f["name"], f.get("gender", "unspecified")) for f in plan.friends)
    grammar = (
        """
Nepali grammar and idiom (a native speaker will read this):
- Transitive verbs in the past tense take the ergative -ले on the subject: "रामले झोला लियो", "आमाले भात पकाउनुभयो". Never "राम झोला लियो".
- RESPECT: elders and older siblings (आमा, बुबा, बाबा, हजुरआमा, हजुरबुबा, काका, काकी, मामा, गुरु, दाइ, दिदी) ALWAYS take honorific verbs: "आमा आउनुभयो", "दाइले खाना खानुभयो", "हजुरआमा घरमा हुनुहुन्छ", "बुबा बजार जानुहुन्छ". Never "आमा आयो" or "दाइले खायो". The child, younger siblings (भाइ, बहिनी) and animals take plain forms ("भाइ खेल्यो", "बिरालो सुत्यो"). If the honorific form is not allowed, write a sentence where the elder is not the subject of a verb.
- Use the natural verb for each noun, never a near-synonym: rain falls "पानी पर्यो" (not "पानी आयो").
- Prefer the lively idiomatic verb: "राम रमायो" over "राम खुसी भयो" where it fits.
- If the natural word is not allowed, REPHRASE the whole sentence around a different idea. Never swap in an unnatural or ungrammatical word to satisfy the letter rules. A shorter correct story beats a longer wrong one.
"""
        if plan.language == "ne"
        else ""
    )
    if plan.language == "ne":
        grammar = grammar.replace("- RESPECT:", gender_rule + "- RESPECT:", 1)
    lim = LEVELS[plan.level]
    key_line = ""
    if plan.key_words:
        key_line += f"Key words for this theme (the child can read these; use them): {' '.join(plan.key_words)}\n"
    if plan.avoid_words:
        key_line += f"Do NOT write these even though they are natural (the child cannot read them yet): {' '.join(plan.avoid_words)}\n"
    if plan.revisit_words:
        key_line += (
            f"Words {plan.learner_name} found hard recently (they can read them now; use each once or twice, "
            f"naturally, for practice): {' '.join(plan.revisit_words)}\n"
        )
    if plan.recent_titles:
        key_line += f"{plan.learner_name}'s recent stories (write something different, new events and title): {'; '.join(plan.recent_titles)}\n"
    prompt = f"""You write decodable reading stories for a {lang} beginner reader aged 4-10 in Nepal.

FIRST, the story must make sense: a story a 6-year-old could retell. Plan it in "plan" before writing:
who is in it, what one of them wants or does, what happens, how it ends. Then:
- Every sentence follows from the one before. No character or thing appears from nowhere.
- Name each person or animal (by name or noun) before any he/she/him/her/it/they refers to them.
  Never a pronoun in the title.
- Every word is there because the story needs it, never only to use a letter. Animals act like
  animals. Every phrase is something a parent would naturally say.
- A shorter story that makes sense beats a longer one that uses more practice letters or words.
  If a word or idea doesn't fit, leave it out and tell a simpler story.
{EXAMPLES.get(plan.language, "")}

Child's name: {plan.learner_name} (always allowed; spell it EXACTLY like this.{name_endings(plan.language, plan.learner_name)})
Write ONLY in {lang}, in its own script: never mix Nepali and English letters, not even in names.
{pronoun_rule(plan.language, plan.learner_name, plan.child_gender, plan.word_bank)}
{friend_lines(plan)}Theme: {plan.theme}
{f"Plot: pick ONE of these that you can tell with words the child can read (or a simpler plot of the same kind), in your own words, details fitting the theme: {plan.plot}" if plan.plot else ""}
Focus units to practise (use them where they fit naturally): {", ".join(u.split(":", 1)[1] for u in plan.target_units)}
{key_line}
{bank_rule}
{_units_line(plan)}

Word bank:
{" ".join(plan.word_bank)}

Rules:
- {f"exactly {lim.sentences[0]}" if lim.sentences[0] == lim.sentences[1] else f"{lim.sentences[0]} to {lim.sentences[1]}"} short sentences, at most {lim.max_words} words each. Simple, warm, one small story. Repetition is good.
- Every word at most {lim.max_len_ne if plan.language == "ne" else lim.max_len_en} {"aksharas (letter clusters)" if plan.language == "ne" else "sounds"} long (the child's name is exempt). Prefer short words.
- {style_for(plan.level, plan.language)}
- A short title using the same constraints.
- Everyday Nepali child life: family, village, animals, food, school.
- No violence, fear, danger, sadness or adult themes.
- "scene": one English sentence describing a picture for the story (animals and objects, no detailed faces).
{grammar}"""
    if feedback:
        lines = []
        for v in feedback:
            if v.unit is None:
                lines.append(f"- '{v.word}': {v.reason}")
            else:
                lines.append(f"- '{v.word}': uses {v.unit.split(':', 1)[1]} which the child cannot read yet")
        prompt += (
            "\nYour previous draft broke the rules. These words are NOT allowed:\n"
            + "\n".join(lines)
            + "\nWrite a new draft that avoids them. Do not just delete words or swap in odd ones: if an idea "
            "needs words the child can't read, change the idea. It must still be one small story that makes sense.\n"
        )
    return prompt


class WriterFailed(Exception):
    """The writer produced no usable draft. generate() counts it as a failed attempt."""

    def __init__(self, reason: str, prompt: str, usage: Usage, latency_ms: int) -> None:
        super().__init__(reason)
        self.reason, self.prompt, self.usage, self.latency_ms = reason, prompt, usage, latency_ms


def write(
    plan: StoryPlan, feedback: list[ViolationOut] | None = None, timeout_ms: int | None = None
) -> tuple[StoryDraft, str, Usage, int]:
    s = settings()
    prompt = build_prompt(plan, feedback)
    t0 = time.perf_counter()
    try:
        r = with_retry(
            lambda: genai_client().models.generate_content(
                model=s.writer_model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=StoryDraft,
                    thinking_config=types.ThinkingConfig(thinking_level=s.writer_thinking_level),
                    temperature=0.7,  # 0.9 wandered: sentences that didn't follow (pilot 2026-11-24)
                    # Thinking counts toward this cap on Gemini 3; 2048 truncated the JSON.
                    # Runaways are bounded by the request timeout instead.
                    max_output_tokens=4096,
                    # Per-call override so generate() can enforce its time budget.
                    http_options=types.HttpOptions(timeout=timeout_ms) if timeout_ms else None,
                ),
            ),
            "writer",
            deadline=time.monotonic() + timeout_ms / 1000 if timeout_ms else None,
        )
    except errors.APIError as e:
        ms = int((time.perf_counter() - t0) * 1000)
        raise WriterFailed(f"model error {e.code}", prompt, Usage(model=s.writer_model), ms) from e

    latency_ms = int((time.perf_counter() - t0) * 1000)
    um = r.usage_metadata
    usage = Usage(
        model=r.model_version or s.writer_model,
        input_tokens=um.prompt_token_count or 0,
        output_tokens=um.candidates_token_count or 0,
        thinking_tokens=um.thoughts_token_count or 0,
    )
    try:
        draft = r.parsed if isinstance(r.parsed, StoryDraft) else StoryDraft.model_validate_json(r.text or "")
    except ValidationError as e:
        finish = r.candidates[0].finish_reason if r.candidates else None
        raise WriterFailed(f"malformed output (finish={finish})", prompt, usage, latency_ms) from e
    return draft, prompt, usage, latency_ms
