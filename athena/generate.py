"""Constrained generation: writer proposes, verifier decides, up to MAX_ATTEMPTS.

Fallbacks are themselves verified, so final_violation_count is always 0:
  pruned    keep the sentences of the last draft that pass (>= 2)
  template  surviving sentences topped up with template sentences (Nepali)
  wordlist  nothing else fits: a decodable word list for practice (last resort)
"""

import json
import os
import random
import time
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from concurrent.futures import TimeoutError as FutureTimeout
from pathlib import Path

from athena.agents import adk_writer, writer
from athena.config import settings
from athena import review, safety
from athena.fallback import template_story
from athena.lexicon import decodable_words, verifier_for
from athena.models import Attempt, GenerationResult, StoryDraft, StoryPlan, ViolationOut
from athena.progression import LEVELS
from athena.verifier.shape import check_shape

MAX_ATTEMPTS = 3
MIN_PRUNED_SENTENCES = 2
LOG = Path(__file__).resolve().parent.parent / "logs" / "generation.jsonl"
# The HTTP timeout only fires on a silent connection; a slow call can run past it
# (seen: 31.6s against a 20s budget). The budget is enforced here instead: the call
# runs on a worker and is abandoned at the deadline (its thread finishes on its own).
_calls = ThreadPoolExecutor(max_workers=8, thread_name_prefix="writer")


def _hedged_write(plan: StoryPlan, feedback, timeout_ms: int | None, hedges: list[int]):
    """writer.write, with a second call if the first is slow. Raises FutureTimeout past the
    budget, or the last WriterFailed if every call failed."""
    deadline = None if timeout_ms is None else time.perf_counter() + timeout_ms / 1000
    left = lambda: None if deadline is None else max(0.0, deadline - time.perf_counter())  # noqa: E731
    first = _calls.submit(writer.write, plan, feedback, timeout_ms)
    try:
        return first.result(timeout=HEDGE_S if deadline is None else min(HEDGE_S, left()))
    except FutureTimeout:
        pass  # slow: hedge below (a fast failure is raised as usual)
    remaining = left()
    if remaining is not None and remaining < 1.0:
        raise FutureTimeout
    hedges.append(1)
    second = _calls.submit(writer.write, plan, feedback, None if remaining is None else int(remaining * 1000))
    pending, failed = {first, second}, None
    while pending:
        done, pending = wait(pending, timeout=left(), return_when=FIRST_COMPLETED)
        if not done:
            raise FutureTimeout
        for f in done:
            try:
                return f.result()
            except writer.WriterFailed as e:
                failed = e
    raise failed


def _violations(result) -> list[ViolationOut]:
    return [ViolationOut(word=v.word, word_index=v.word_index, unit=v.unit, reason=v.reason) for v in result.violations]


MIN_CALL_MS = 5_000
# A writer call usually answers in ~2.5 s, but now and then one stalls for 10-70 s (seen: Vertex
# 504s, 2026-11-23). Past HEDGE_S, a second identical call starts; the first usable draft wins.
HEDGE_S = 6.0
JUDGE_S = 4.0  # the review never holds a story longer than this (sense fails open; safety re-checks)
SENSE = "the story does not make sense"


def name_tokens(names) -> frozenset[str]:
    """People's names, always allowed in a story: each word, as written and lower-cased."""
    return frozenset(w for n in names if n for w in (*n.split(), *n.lower().split()))


def plan_names(plan: StoryPlan) -> frozenset[str]:
    """The child's name and the best friend(s) in this story."""
    return name_tokens([plan.learner_name, *(f["name"] for f in plan.friends)])


def generate(
    plan: StoryPlan,
    log: bool = True,
    budget_s: float | None = None,
    check_safety: bool = True,
    engine: str | None = None,
    check_sense: bool = True,
) -> GenerationResult:
    """budget_s: total time for model attempts. Past it, go straight to the verified fallback."""
    t0 = time.perf_counter()
    mastery = frozenset(plan.mastery)
    sense_log: list[dict] = []
    hedges: list[int] = []  # slow writer calls that got a second, parallel call
    reviews: dict[tuple, review.Review] = {}  # one review (safety + sense) per text, reused below

    def makes_sense(title: str, sentences: list[str]) -> tuple[bool, str]:
        """One review call (athena/review.py), bounded by JUDGE_S and the budget. Sense fails open;
        its safety verdict is kept for the safety stage, so there is no second model call."""
        if not check_sense:
            return True, ""
        wait = JUDGE_S
        if budget_s is not None:
            wait = max(1.0, min(wait, budget_s - (time.perf_counter() - t0)))
        try:
            rv = _calls.submit(review.review, plan.language, title, sentences, plan.learner_name,
                               plan.child_gender).result(timeout=wait)
        except FutureTimeout:
            # Rare (review p50 ~1.3 s). Passing beats a template for every slow review (2026-11-27:
            # too many templates); the safety stage still screens this text with its own call.
            sense_log.append({"ok": True, "reason": "not checked in time", "ms": int(wait * 1000)})
            return True, "not checked in time"
        reviews[(title, tuple(sentences))] = rv
        sense_log.append({"ok": rv.makes_sense, "reason": rv.sense_reason, "ms": rv.ms})
        return rv.makes_sense, rv.sense_reason

    def has_key_word(sentences: list[str]) -> bool:
        text = " ".join(sentences)
        return not plan.key_words or any(k in text for k in plan.key_words)

    names = plan_names(plan)
    verifier = verifier_for(plan.language, mastery, names)
    limits = LEVELS[plan.level]

    def shape_ok(sentences: list[str]) -> bool:
        return not check_shape(plan.language, sentences, limits, names)

    attempts: list[Attempt] = []
    banned: dict[str, ViolationOut] = {}  # cumulative, so later drafts don't reintroduce old mistakes
    draft = None
    outcome = None

    def code_check(title: str, sentences: list[str]) -> list[ViolationOut]:
        """The same gate for both engines: letters the child can read + story shape."""
        result = verifier.verify("\n".join([title, *sentences]))
        shape = check_shape(plan.language, [title, *sentences], limits, names)
        return _violations(result) + [
            ViolationOut(word=v.word, word_index=v.word_index, unit=None, reason=v.reason) for v in shape
        ]

    engine = engine or settings().writer_engine
    if engine == "adk":
        # ADK agent: drafts, calls the verifier tool, code ends the turn on acceptance.
        checks: list[dict] = []  # filled live, so drafts made before a timeout are kept for pruning
        try:
            fut = _calls.submit(adk_writer.write_with_tool, plan, code_check, checks)
            accepted, checks, usage, latency = fut.result(timeout=budget_s)
        except Exception as e:  # noqa: BLE001 - timeout / model error: verified fallback below
            accepted, usage, latency = None, writer.Usage(), int((time.perf_counter() - t0) * 1000)
            checks = list(checks)
            stopped = Attempt(n=len(checks) + 1, prompt="adk", title="", sentences=[], latency_ms=0, usage=usage,
                              violations=[ViolationOut(word="", word_index=-1, unit=None, reason=f"agent: {type(e).__name__}")])
        else:
            stopped = None
        per = latency // max(1, len(checks))
        for i, c in enumerate(checks, 1):
            attempts.append(Attempt(n=i, prompt="adk:verify_story", title=c["title"], sentences=c["sentences"],
                                    violations=c["violations"], latency_ms=per,
                                    usage=usage if i == 1 else writer.Usage(model=usage.model)))
        if stopped:
            if not checks:
                stopped.latency_ms = latency
            attempts.append(stopped)
        if checks:
            last = checks[-1]
            draft = accepted or StoryDraft(title=last["title"], sentences=last["sentences"], scene=plan.theme)
        if accepted and not makes_sense(accepted.title, accepted.sentences)[0]:
            accepted = None  # verified but nonsense: the fallbacks below decide
        if accepted:
            final_check = verifier.verify("\n".join([accepted.title, *accepted.sentences]))
            outcome = "first_pass" if len(checks) == 1 else "regenerated"
            title, sentences, units = accepted.title, accepted.sentences, final_check.units_used

    for n in range(1, MAX_ATTEMPTS + 1):
        if engine == "adk":
            break  # the agent made its own attempts
        timeout_ms = None
        if budget_s is not None:
            remaining_ms = int((budget_s - (time.perf_counter() - t0)) * 1000)
            if remaining_ms < MIN_CALL_MS:
                break  # out of time: verified fallback below
            timeout_ms = remaining_ms
        try:
            try:
                draft, prompt, usage, latency = _hedged_write(plan, list(banned.values()) or None, timeout_ms, hedges)
            except FutureTimeout:
                raise writer.WriterFailed(
                    "time budget exceeded", writer.build_prompt(plan), writer.Usage(), timeout_ms or 0
                ) from None
        except writer.WriterFailed as e:
            # No usable draft (truncated JSON, model error): a failed attempt, not a crash.
            attempts.append(
                Attempt(
                    n=n,
                    prompt=e.prompt,
                    title="",
                    sentences=[],
                    violations=[ViolationOut(word="", word_index=-1, unit=None, reason=e.reason)],
                    latency_ms=e.latency_ms,
                    usage=e.usage,
                )
            )
            continue
        draft.sentences = draft.sentences[: limits.sentences[1]]  # too many sentences: keep the first
        # The child reads the title too, so it is verified with the story.
        result = verifier.verify("\n".join([draft.title, *draft.sentences]))
        # Shape (word length, words per sentence) is enforced like letters: fed back, never shipped.
        shape = check_shape(plan.language, [draft.title, *draft.sentences], limits, names)
        violations = _violations(result) + [
            ViolationOut(word=v.word, word_index=v.word_index, unit=None, reason=v.reason) for v in shape
        ]
        for v in violations:
            banned.setdefault(v.word, v)
        attempts.append(
            Attempt(
                n=n,
                prompt=prompt,
                title=draft.title,
                sentences=draft.sentences,
                violations=violations,
                latency_ms=latency,
                usage=usage,
            )
        )
        if result.ok and not shape:
            sense, why = makes_sense(draft.title, draft.sentences)
            if sense:
                outcome = "first_pass" if n == 1 else "regenerated"
                title, sentences, units = draft.title, draft.sentences, result.units_used
                break
            # every word is readable but it doesn't add up: the reason goes back to the writer
            v = ViolationOut(word="", word_index=-1, unit=None,
                             reason=f"{SENSE}: {why}. Rewrite the WHOLE story so the sentences connect; keep every word readable")
            banned[SENSE] = v
            attempts[-1].violations.append(v)

    if outcome is None:
        # draft is the last usable one, or None if every attempt failed outright
        kept = [s for s in draft.sentences if verifier.verify(s).ok and shape_ok([s])] if draft else []
        title = draft.title if draft and verifier.verify(draft.title).ok and shape_ok([draft.title]) else ""
        # a pruned story must still be about its theme and still make sense, or it is not shipped
        if len(kept) >= MIN_PRUNED_SENTENCES and has_key_word(kept) and makes_sense(title or plan.learner_name, kept)[0]:
            outcome, sentences = "pruned", kept
            title = title or (plan.key_words[0] if plan.key_words else plan.learner_name)
        else:
            readable = decodable_words(plan.language, mastery)
            t_title, extra = template_story(plan.language, verifier, readable, plan.key_words, random.Random(), plan.learner_name)
            # the template alone (one subject), not topped up with the draft's failed sentences
            extra = [x for x in extra if shape_ok([x])]
            if t_title and not shape_ok([t_title]):
                t_title = ""
            if len(extra) >= MIN_PRUNED_SENTENCES:
                outcome, sentences = "template", extra[: limits.sentences[1]]
                title = t_title or title or plan.learner_name
            else:
                short = [w for w in plan.word_bank if shape_ok([w])]
                outcome, sentences = "wordlist", [" ".join(short[:12])]
                title = plan.learner_name  # not the failed draft's title: a word list is not that story
        units = verifier.verify("\n".join([title, *sentences])).units_used

    final = verifier.verify("\n".join([title, *sentences]))
    assert final.ok, f"verifier guarantee broken: {final.violations}"  # never ship a violation
    if outcome != "wordlist":  # a word list is not sentences; its words were length-filtered above
        assert shape_ok([title, *sentences]), "shape limits broken"

    # Safety before display (PLAN §11). Model-written text gets blocklist + model screen;
    # curated templates and word lists get the blocklist. Unsafe -> curated template.
    safety_info: dict = {}
    if check_safety:
        ts = time.perf_counter()
        verdict = safety.check(plan.language, title, sentences, model=outcome in ("first_pass", "regenerated", "pruned"),
                               prior=reviews.get((title, tuple(sentences))))
        replaced = False
        if not verdict.safe:
            readable = decodable_words(plan.language, mastery)
            t_title, extra = template_story(plan.language, verifier, readable, plan.key_words, random.Random(1), plan.learner_name)
            extra = [x for x in extra if shape_ok([x])][: limits.sentences[1]]
            if len(extra) >= MIN_PRUNED_SENTENCES and safety.check(plan.language, t_title, extra, model=False).safe:
                title, sentences, outcome = (t_title if shape_ok([t_title]) else plan.learner_name), extra, "template"
            else:
                short = [w for w in plan.word_bank if shape_ok([w]) and not safety.blocklisted(plan.language, [w])]
                title, sentences, outcome = plan.learner_name, [" ".join(short[:12])], "wordlist"
            final = verifier.verify("\n".join([title, *sentences]))
            assert final.ok, "replacement broke the verifier guarantee"
            units = final.units_used
            replaced = True
        safety_info = {
            "safe": verdict.safe,
            "stage": verdict.stage,
            "reason": verdict.reason,
            "ms": int((time.perf_counter() - ts) * 1000),
            "replaced": replaced,
        }

    res = GenerationResult(
        plan=plan,
        attempts=attempts,
        outcome=outcome,
        title=title,
        sentences=sentences,
        scene=draft.scene if draft else plan.theme,
        units_used=sorted(units),
        first_pass_violations=len(attempts[0].violations) if attempts else 0,
        final_violation_count=len(final.violations),
        total_latency_ms=int((time.perf_counter() - t0) * 1000),
        safety={**safety_info, **({"sense": sense_log} if sense_log else {}), **({"hedged": len(hedges)} if hedges else {})},
    )
    if log and os.environ.get("K_SERVICE"):  # Cloud Run: the disk is memory; stdout goes to Cloud Logging
        print(res.model_dump_json(), flush=True)
    elif log:
        LOG.parent.mkdir(exist_ok=True)
        with LOG.open("a", encoding="utf-8") as f:
            f.write(res.model_dump_json() + "\n")
    return res


def summary(res: GenerationResult) -> str:
    lines = [f"[{res.plan.language}] theme: {res.plan.theme}  focus: {' '.join(res.plan.target_units)}"]
    for a in res.attempts:
        bad = ", ".join(f"{v.word}({v.unit or v.reason})" for v in a.violations[:8])
        more = f" +{len(a.violations) - 8}" if len(a.violations) > 8 else ""
        lines.append(
            f"  attempt {a.n}: {len(a.violations)} violations  {a.latency_ms}ms  "
            f"think={a.usage.thinking_tokens}  {bad}{more}"
        )
    lines.append(f"  outcome: {res.outcome}  final violations: {res.final_violation_count}  total {res.total_latency_ms}ms")
    lines.append(f"  « {res.title} »")
    lines += [f"    {s}" for s in res.sentences]
    lines.append(f"  scene: {res.scene}")
    return "\n".join(lines)


if __name__ == "__main__":
    print(json.dumps({"log": str(LOG)}))
