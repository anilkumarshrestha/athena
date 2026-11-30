"""Eval B: are the stories logical? A strict grader, eval-time only (never on the child's path).

  python eval/grade_stories.py --state                 # real stories children were shown (state/stories)
  python eval/grade_stories.py eval/results/<stamp>.jsonl   # an eval run

The app's own sense check is fast and lenient (Flash-Lite, minimal thinking), so its "coherent"
rate can't see stories like "Idika and Him / Idika will sit with him. A big brown dog will jog
down." (pilot 2026-11-24). This grader uses the writer model with thinking and a fixed checklist:
  referents_ok  every he/him/his/she/her/it/they points to someone or something named earlier
  follows       each sentence follows from the one before
  has_story     who, what they do or want, and an ending
  no_filler     no word or phrase there only because the child can read it; natural language
logical = all four. Writes <input>.grades.jsonl and prints rates per language.
"""

import argparse
import json
import statistics
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from google.genai import types  # noqa: E402
from pydantic import BaseModel  # noqa: E402

from athena.config import genai_client, settings  # noqa: E402
from athena.retry import with_retry  # noqa: E402

MODEL_WRITTEN = ("first_pass", "regenerated", "pruned")


class Grade(BaseModel):
    referents_ok: bool
    follows: bool
    has_story: bool
    no_filler: bool
    score: int  # 1-5 overall, as a story a parent would read to a child
    reason: str


def prompt(lang: str, title: str, sentences: list[str], name: str, gender: str) -> str:
    language = "Nepali" if lang == "ne" else "English"
    story = "\n".join([title, *sentences])
    who = f"{name} is the child reading it ({gender})." if name else ""
    return (
        f"Grade this {language} beginner reading story strictly. It is written only with words a young child "
        f"can decode, so it is short and plain; plain is fine, nonsense is not. {who}\n\n{story}\n\n"
        "referents_ok: every pronoun (he/him/his/she/her/it/they; Nepali उ/उनी/उनले/यो/त्यो) refers to a person, "
        "animal or thing NAMED EARLIER in the title or story, of the right gender and number. A pronoun in the "
        "title, or one with no one to point to, is false.\n"
        "follows: every sentence follows from the one before; no jumps to unrelated events or characters "
        "that appear from nowhere.\n"
        "has_story: there is a who, something they do or want, and an ending a child could retell.\n"
        "no_filler: no word or phrase is there only to use a letter; animals do not think or speak wishes "
        "unless the story sets that up; every phrase is natural " + language + " a parent would say.\n"
        "score: 1-5 as a story a parent would happily read to a child. reason: the worst problem, quoting it."
    )


def grade(lang: str, title: str, sentences: list[str], name: str = "", gender: str = "") -> Grade:
    r = with_retry(
        lambda: genai_client("judge").models.generate_content(
            model=settings().writer_model,
            contents=prompt(lang, title, sentences, name, gender),
            config=types.GenerateContentConfig(
                response_mime_type="application/json", response_schema=Grade, temperature=0,
                max_output_tokens=2048, thinking_config=types.ThinkingConfig(thinking_level="medium"),
            ),
        ),
        "grade",
    )
    return r.parsed if isinstance(r.parsed, Grade) else Grade.model_validate_json(r.text or "")


def from_state(limit: int) -> list[dict]:
    learners = json.loads((ROOT / "state" / "learners.json").read_text())
    learners = learners.get("learners", learners)
    people = {l["id"]: l for l in (learners.values() if isinstance(learners, dict) else learners)}
    out = []
    for f in sorted((ROOT / "state" / "stories").glob("*.jsonl")):
        for line in f.read_text().splitlines():
            e = json.loads(line)
            if e.get("type") == "story" and e.get("outcome") in MODEL_WRITTEN:
                p = people.get(f.stem, {})
                out.append({"lang": e["lang"], "title": e["title"], "sentences": e["sentences"], "outcome": e["outcome"],
                            "name": (p.get("name") or {}).get(e["lang"], ""), "gender": (p.get("profile") or {}).get("gender", "")})
    return out[-limit:]


def from_results(path: Path) -> list[dict]:
    out = []
    for line in path.read_text().splitlines():
        r = json.loads(line)
        if r.get("outcome") in MODEL_WRITTEN:
            p = r["plan"]
            out.append({"lang": p["language"], "title": r["title"], "sentences": r["sentences"], "outcome": r["outcome"],
                        "name": p.get("learner_name", ""), "gender": p.get("child_gender", "")})
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("results", nargs="?", type=Path)
    ap.add_argument("--state", action="store_true", help="grade the stories children were shown")
    ap.add_argument("--limit", type=int, default=60)
    ap.add_argument("--workers", type=int, default=3)
    args = ap.parse_args()
    stories = from_state(args.limit) if args.state else from_results(args.results)
    out_path = (ROOT / "eval" / "results" / "state.grades.jsonl") if args.state else args.results.with_suffix(".grades.jsonl")

    def one(s: dict) -> dict:
        try:
            return {**s, **grade(s["lang"], s["title"], s["sentences"], s["name"], s["gender"]).model_dump()}
        except Exception as e:  # noqa: BLE001 - recorded, not hidden
            return {**s, "error": f"{type(e).__name__}: {str(e)[:120]}"}

    with ThreadPoolExecutor(args.workers) as pool:
        rows = list(pool.map(one, stories))
    out_path.write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n")
    for lang in ("ne", "en"):
        rs = [r for r in rows if r["lang"] == lang and "error" not in r]
        if not rs:
            continue
        rate = lambda k: sum(r[k] for r in rs) / len(rs)  # noqa: E731
        logical = sum(all(r[k] for k in ("referents_ok", "follows", "has_story", "no_filler")) for r in rs) / len(rs)
        print(f"{lang}: n={len(rs)} logical={logical:.0%} referents={rate('referents_ok'):.0%} follows={rate('follows'):.0%} "
              f"story={rate('has_story'):.0%} no_filler={rate('no_filler'):.0%} score={statistics.mean(r['score'] for r in rs):.1f}")
    print("errors:", sum("error" in r for r in rows), "->", out_path)


if __name__ == "__main__":
    main()
