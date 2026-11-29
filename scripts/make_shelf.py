"""Write the shelf of ready-made stories for the demo children, into data/shelf/.

  .venv/bin/python scripts/make_shelf.py            # 4 stories per demo child and language
  .venv/bin/python scripts/make_shelf.py --n 6
  .venv/bin/python scripts/make_shelf.py --only sita/en --top-up   # keep sita/en, add until 4

Same pipeline as the app (planner -> writer -> verifier -> safety, picture in parallel), at
each demo child's demo levels (athena/demo.py), so the app's prepared-story check accepts them.
Only stories the model wrote and the verifier passed (first draft or rewritten) are kept: the
shelf is what a judge sees first. Pictures are shrunk to 800 px JPEG.
"""

import argparse
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from athena import api  # noqa: E402
from athena.agents.planner import base_theme  # noqa: E402
from athena.demo import PLANS  # noqa: E402
from athena.shelf import SHELF  # noqa: E402
from athena.store import MemoryStore, _seed, learner_from_dict, learner_to_dict  # noqa: E402


def shrink(data: bytes) -> bytes:
    return subprocess.run(["ffmpeg", "-loglevel", "error", "-i", "pipe:0", "-vf", "scale=800:-1", "-q:v", "4",
                           "-f", "mjpeg", "pipe:1"], input=data, capture_output=True, check=True).stdout


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=4)
    ap.add_argument("--only", action="append", default=[], metavar="CHILD/LANG",
                    help="only these shelves, e.g. sita/en (repeatable); default: all")
    ap.add_argument("--top-up", action="store_true",
                    help="keep the stories already on a shelf and add new ones until it holds --n")
    args = ap.parse_args()
    SHELF.mkdir(parents=True, exist_ok=True)
    # The demo children as a fresh deploy seeds them, never the local state/ (2026-11-29: a Sita who
    # had played locally knew न्छ, so her shelf was unreadable for every visitor's Sita).
    seeded = MemoryStore()
    _seed(seeded)
    for tid in ("sita", "ram", "leo"):
        t = seeded.learners[tid]
        child = learner_from_dict(learner_to_dict(t))  # a working copy at the demo levels
        plan = PLANS.get(child.name["en"], PLANS["Sita"])
        child.level = dict(plan["level"])
        langs = {"en": ["en"], "ne": ["ne"]}.get(child.profile.get("languages", "both"), ["ne", "en"])
        for lang in langs:
            if args.only and f"{tid}/{lang}" not in args.only:
                continue
            path = SHELF / f"{tid}_{lang}.json"
            out = json.loads(path.read_text(encoding="utf-8")) if args.top_up and path.exists() else []
            titles, tries = {i["result"]["title"] for i in out}, 0
            # The working copy has no history, so the planner would pick the same theme every time:
            # treat the shelf so far as what the child just read, so each new story differs.
            api._recent = lambda _l, _lang, out=out: (
                [], frozenset(base_theme(i["result"]["plan"]["theme"]) for i in out),
                [i["result"]["title"] for i in reversed(out)])
            while len(out) < args.n and tries < args.n * 4:
                tries += 1
                result, image = api._compose(child, lang, None, "loop", 60)
                if result.outcome not in ("first_pass", "regenerated") or result.title in titles:
                    print(f"  {tid}/{lang}: skip ({result.outcome})", flush=True)
                    continue
                try:
                    data, _mime, _usage, _ms = image.result(timeout=240)
                except Exception as e:  # noqa: BLE001 - no picture: try another story
                    print(f"  {tid}/{lang}: picture failed ({type(e).__name__})", flush=True)
                    continue
                k = len(out)
                fn = f"{tid}_{lang}_{k}.jpg"
                (SHELF / fn).write_bytes(shrink(data))
                titles.add(result.title)
                out.append({"result": json.loads(result.model_dump_json()), "image": fn})
                print(f"{tid}/{lang} {k}: {result.title} ({result.outcome})", flush=True)
            path.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print("done")


if __name__ == "__main__":
    main()
