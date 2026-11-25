"""A shelf of ready-made stories for the demo children (Sita, Ram, Leo).

A visitor's first stories should appear at once, even on a cold Cloud Run instance. The shelf is
written ahead by scripts/make_shelf.py with the same planner -> writer -> verifier -> safety
pipeline and the story's picture, and shipped in data/shelf/. A shelf story goes into the
child's "prepared next story" slot (athena/api.py), which re-checks it against the child's
CURRENT letters and level before serving it, exactly like a story prepared in the background.

  data/shelf/<template>_<lang>.json   [{"result": GenerationResult, "image": "<file>.jpg"}]
  data/shelf/<file>.jpg               the picture (shrunk, ~80 KB)

Which shelf story comes next is decided from the child's own story history (titles they have
read, passed in by the caller), not from a counter in memory: a counter restarts at the first
story on every cold start or new instance, so one story ("Dad and Sita") kept coming back.
"""

import json
import threading
from collections.abc import Sequence
from concurrent.futures import Future
from functools import lru_cache
from pathlib import Path

from athena.models import GenerationResult, Usage

SHELF = Path(__file__).resolve().parent.parent / "data" / "shelf"

# (learner, lang) -> titles handed out by THIS process: a story taken but discarded unread (e.g. no
# longer readable) is not offered again and again. History is the durable record.
_handed: dict[tuple[str, str], set[str]] = {}
_lock = threading.Lock()


def _picture(item: dict) -> Future:
    image: Future = Future()
    pic = SHELF / item["image"] if item.get("image") else None
    if pic and pic.exists():
        image.set_result((pic.read_bytes(), "image/jpeg", Usage(model="shelf"), 0))
    else:
        image.set_exception(RuntimeError("no shelf picture"))
    return image


@lru_cache
def _load(template: str, language: str) -> list[dict]:
    path = SHELF / f"{template}_{language}.json"
    if not path.exists():
        return []
    return json.loads(path.read_text(encoding="utf-8"))


def take(learner, language: str, read_titles: Sequence[str] = ()):
    """(GenerationResult, image Future) for a demo child's next shelf story, or None.
    The first shelf story this child has not read yet (read_titles: from their history) and this
    process has not handed out already; None once all are used, so a fresh story is composed."""
    template = learner.profile.get("demo_of")
    if not template and learner.profile.get("demo_copy"):  # copies made before demo_of existed
        template = {"Sita": "sita", "Ram": "ram", "Leo": "leo"}.get(learner.name.get("en", ""))
    if not template:
        return None
    read = set(read_titles)
    with _lock:
        handed = _handed.setdefault((learner.id, language), set())
        item = next((i for i in _load(template, language)
                     if i["result"]["title"] not in read and i["result"]["title"] not in handed), None)
        if item is None:
            return None
        handed.add(item["result"]["title"])
    return GenerationResult.model_validate(item["result"]), _picture(item)


SHELF_NAMES = ("सीता", "राम", "लियो", "Sita", "Ram", "Leo")  # the demo children the shelf stories name


def readable(learner, language: str, verifier, read_titles: Sequence[str] = (),
             exclude_names: tuple[str, ...] = SHELF_NAMES):
    """Last resort before a bare word list: a shelf story THIS child can read, checked by the
    verifier against their own letters. Stories naming another demo child are skipped.
    Prefers one the child has not read (read_titles: from their history, newest first); if they
    have read every candidate, the one read longest ago, so the same story does not repeat."""
    names = set(exclude_names) - set(learner.name.values())
    titles = list(read_titles)

    def staleness(result: GenerationResult) -> int:  # higher = read longer ago; unread = highest
        return titles.index(result.title) if result.title in titles else len(titles)

    best: tuple[GenerationResult, dict] | None = None
    for path in sorted(SHELF.glob(f"*_{language}.json")):
        for item in _load(path.stem.rsplit("_", 1)[0], language):
            result = GenerationResult.model_validate(item["result"])
            text = "\n".join([result.title, *result.sentences])
            if any(n in text for n in names) or not verifier.verify(text).ok:
                continue
            if result.title not in titles:  # unread: take it now
                return result, _picture(item)
            if best is None or staleness(result) > staleness(best[0]):
                best = (result, item)
    return (best[0], _picture(best[1])) if best else None
