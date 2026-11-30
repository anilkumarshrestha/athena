"""Eval A: constraint satisfaction + cost/latency, per language.

  python eval/run_eval.py --n 3            # 3 generations per language
  python eval/run_eval.py --n 50 --workers 4

Cycles through mastery presets and themes with fixed seeds. Text only (no images):
the illustrator is irrelevant to the constraint numbers.
Writes eval/results/<stamp>.jsonl (one GenerationResult per line) and <stamp>.summary.json.
"""

import argparse
import json
import statistics
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from athena.agents.planner import plan  # noqa: E402
from athena.generate import generate  # noqa: E402
from athena.models import GenerationResult  # noqa: E402
from athena.presets import preset  # noqa: E402

RESULTS = ROOT / "eval" / "results"
PRICES = ROOT / "eval" / "prices.json"

SETS = {
    "ne": ["ne_basic", "ne_mid", "ne_mid_conj", "ne_early"],
    "en": ["en_satpin_sh", "en_p2", "en_p3", "en_p3_no_sh"],
}
NAMES = {"ne": "सीता", "en": "Sita"}


def pct(xs: list[float], q: float) -> float:
    xs = sorted(xs)
    return xs[min(len(xs) - 1, round(q * (len(xs) - 1)))] if xs else 0.0


def cost_usd(r: GenerationResult, prices: dict) -> float | None:
    total = 0.0
    for a in r.attempts:
        p = next((v for k, v in prices.items() if a.usage.model.startswith(k)), None)
        if not p or p.get("input_per_m") is None:
            return None
        out = a.usage.output_tokens + a.usage.thinking_tokens  # thinking billed as output
        total += a.usage.input_tokens / 1e6 * p["input_per_m"] + out / 1e6 * p["output_per_m"]
    return total


def _mixed_script(r: GenerationResult) -> bool:
    """Latin letters in a Nepali story, or non-English letters in an English one ("Leoसंग")."""
    text = " ".join([r.title, *r.sentences])
    if r.plan.language == "ne":
        return any("a" <= c.lower() <= "z" for c in text)
    return any(c.isalpha() and not c.isascii() for c in text)


def quality(rs: list[GenerationResult]) -> dict:
    """Pilot 2026-11-23 metrics: does the story make sense, is it about its theme, one script."""
    written = [r for r in rs if r.outcome in ("first_pass", "regenerated", "pruned") and r.safety.get("sense")]
    themed = [r for r in rs if r.plan.key_words]
    return {
        "coherent_rate": (sum(r.safety["sense"][-1]["ok"] for r in written) / len(written)) if written else None,
        "sense_rewrites_mean": statistics.mean(sum(not s["ok"] for s in r.safety.get("sense", [])) for r in rs),
        "theme_word_rate": (sum(any(k in " ".join(r.sentences) for k in r.plan.key_words) for r in themed) / len(themed))
        if themed else None,
        "mixed_script": sum(_mixed_script(r) for r in rs),
        "review_ms_p50": pct([x["ms"] for r in rs for x in r.safety.get("sense", []) if "ms" in x], 0.5),
        "safety_replaced": sum(bool(r.safety.get("replaced")) for r in rs),
        "hedged_calls": sum(r.safety.get("hedged", 0) for r in rs),
    }


def summarize(rows: list[tuple[str, GenerationResult]], prices: dict) -> dict:
    out = {}
    for lang in ("ne", "en"):
        rs = [r for _, r in rows if r.plan.language == lang]
        if not rs:
            continue
        lat = [r.total_latency_ms for r in rs]
        costs = [cost_usd(r, prices) for r in rs]
        outcomes = {o: sum(r.outcome == o for r in rs) for o in ("first_pass", "regenerated", "pruned", "template", "wordlist")}
        out[lang] = {
            "n": len(rs),
            "first_pass_ok_rate": outcomes["first_pass"] / len(rs),
            "first_pass_mean_violations": statistics.mean(r.first_pass_violations for r in rs),
            "final_violation_count_total": sum(r.final_violation_count for r in rs),
            "mean_attempts": statistics.mean(len(r.attempts) for r in rs),
            "fallback_rate": (outcomes["pruned"] + outcomes["template"] + outcomes["wordlist"]) / len(rs),
            "wordlist_rate": outcomes["wordlist"] / len(rs),
            "outcomes": outcomes,
            "latency_ms_p50": pct(lat, 0.5),
            "latency_ms_p95": pct(lat, 0.95),
            "tokens_mean": {
                k: statistics.mean(sum(getattr(a.usage, k) for a in r.attempts) for r in rs)
                for k in ("input_tokens", "output_tokens", "thinking_tokens")
            },
            "cost_usd_per_story": statistics.mean(costs) if all(c is not None for c in costs) else None,
            "models": sorted({a.usage.model for r in rs for a in r.attempts}),
            **quality(rs),
        }
    return out


LEVEL = 2  # story size to generate at (--level); 4-6 added after the pilot (2026-11-23)


def run_one(job: tuple[str, str, int]) -> tuple[str, GenerationResult | str]:
    """Returns the result, or an error string. 429s are retried with backoff."""
    lang, set_name, i = job
    _, mastery = preset(set_name)
    # Sita is a girl: the app always passes the child's gender (Nepali verbs agree with it)
    p = plan(lang, mastery, NAMES[lang], seed=i, level=LEVEL, child_gender="girl")  # planner picks a readable theme
    for wait in (10, 30, 60, None):
        try:
            return set_name, generate(p, log=False)
        except Exception as e:  # noqa: BLE001 - recorded, not hidden
            if wait is None or "429" not in str(e):
                return set_name, f"{lang}: {type(e).__name__}: {str(e)[:200]}"
            time.sleep(wait)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=3, help="generations per language")
    ap.add_argument("--workers", type=int, default=2, help="Vertex 429s above ~2 concurrent")
    ap.add_argument("--level", type=int, default=2, help="story size 1-6")
    args = ap.parse_args()
    global LEVEL
    LEVEL = args.level

    # sizes 4-6 are for readers who know most letters (placement's sentence tier): eval them there
    sets = {"ne": ["ne_mid_conj"], "en": ["en_p3", "en_p3_no_sh"]} if LEVEL >= 4 else SETS
    jobs = [(lang, sets[lang][i % len(sets[lang])], i) for lang in ("ne", "en") for i in range(args.n)]
    prices = json.loads(PRICES.read_text()) if PRICES.exists() else {}
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    RESULTS.mkdir(parents=True, exist_ok=True)

    t0 = time.perf_counter()
    rows: list[tuple[str, GenerationResult]] = []
    errors: list[str] = []
    with ThreadPoolExecutor(args.workers) as pool, (RESULTS / f"{stamp}.jsonl").open("w", encoding="utf-8") as f:
        for fut in as_completed([pool.submit(run_one, j) for j in jobs]):
            set_name, r = fut.result()
            if isinstance(r, str):
                errors.append(r)
                print(f"ERROR {set_name}: {r}", flush=True)
                continue
            rows.append((set_name, r))
            f.write(json.dumps({"set": set_name, **r.model_dump()}, ensure_ascii=False) + "\n")
            f.flush()
            print(
                f"{r.plan.language} {set_name:<13} {r.outcome:<11} attempts={len(r.attempts)} "
                f"first_pass_violations={r.first_pass_violations:<3} {r.total_latency_ms:>6}ms  {r.title}",
                flush=True,
            )

    shipped_violations = sum(r.final_violation_count for _, r in rows)
    problems = []
    if errors:
        problems.append(f"{len(errors)} job(s) errored")
    if len(rows) + len(errors) != len(jobs):
        problems.append(f"{len(jobs) - len(rows) - len(errors)} job(s) missing")
    if shipped_violations:
        problems.append(f"{shipped_violations} violation(s) shipped: verifier guarantee broken")

    summary = {
        "stamp": stamp,
        "status": "FAILED" if problems else "SUCCESS",
        "problems": problems,
        "jobs": len(jobs),
        "completed": len(rows),
        "n_per_lang": args.n,
        "wall_s": round(time.perf_counter() - t0, 1),
        "errors": errors,
        **summarize(rows, prices),
    }
    summary["story_size"] = LEVEL
    (RESULTS / f"{stamp}.summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    # Last line is the verdict; exit code matches it.
    print(f"EVAL {summary['status']}: {len(rows)}/{len(jobs)} completed" + (f" — {'; '.join(problems)}" if problems else ""))
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
