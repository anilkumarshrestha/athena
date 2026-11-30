"""The child's quest (UX_AUDIT §8, DESIGN.md §6.14): the path on their home, from where the letter
game placed them, through the letter levels they don't know yet, to bigger stories and faster
reading. Pure code from data the app already keeps; no model.

Stops, in order:
  start      "Basecamp" (the first stop is always called that on screen): the letter levels below the
             placement level (only if above 1)
  letters n  reading level n (placement..10), holding its letters (letter_map)
  stories s  story size s (2, 3), placed where it usually comes: after letter levels 4 and 7
  speed w    words per minute w (median of the last 3 readings), after the letters
The child's current stop is the first letter level not yet done (a speed stop once every letter is
done). Bigger stories run alongside the letters (they come from reading accuracy), so they never
block the path: one behind the child and not reached yet stays open. Bigger stories reached early
(ahead of the child's letter level) move to just behind the child, so the path always reads done,
then the child, then locked. Stops after the current one are locked.
"""

from dataclasses import dataclass, field
from statistics import median

from athena.letter_map import letter_map
from athena.mastery import UnitState

STORIES_AFTER = {4: 2, 7: 3, 8: 4, 9: 5, 10: 6}  # after letter level 4: story size 2; ... 10: size 6
SPEED = {"ne": [20, 30, 45], "en": [20, 40, 60]}  # 45: Nepal's grade-3 benchmark (UX_AUDIT §2)


@dataclass
class Stop:
    kind: str  # start | letters | stories | speed
    n: int  # letters: level; stories: story size; speed: words per minute; start: placement level
    done: bool
    units: list[tuple[str, str]] = field(default_factory=list)  # letters on it (start, letters)
    locked: bool = False


def recent_wcpm(language: str, sessions: list[dict], k: int = 3) -> float | None:
    reads = [s["wcpm"] for s in sorted(sessions, key=lambda s: s.get("at", 0)) if s.get("lang") == language and s.get("wcpm")]
    return median(reads[-k:]) if reads else None


def quest(language: str, units: dict[str, UnitState], placed: int, story_size: int,
          sessions: list[dict]) -> tuple[list[Stop], int]:
    """The stops of this child's path and the index of their current stop."""
    islands, _level = letter_map(language, units)
    placed = max(1, min(placed, len(islands)))
    stops: list[Stop] = []
    if placed > 1:
        below = [u for i in islands[: placed - 1] for u in i.units]
        stops.append(Stop("start", placed, True, below))
        # bigger stories that usually come before the placement level, if not reached yet
        stops += [Stop("stories", size, False) for lvl, size in STORIES_AFTER.items()
                  if lvl < placed and story_size < size]
    for island in islands[placed - 1:]:
        stops.append(Stop("letters", island.n, island.done, island.units))
        if island.n in STORIES_AFTER:
            size = STORIES_AFTER[island.n]
            stops.append(Stop("stories", size, story_size >= size))
    wcpm = recent_wcpm(language, sessions) or 0
    stops += [Stop("speed", w, wcpm >= w) for w in SPEED.get(language, SPEED["en"])]
    current = next((i for i, s in enumerate(stops) if not s.done and s.kind != "stories"), len(stops) - 1)
    # bigger stories reached early: behind the child, not a medal floating above the locks
    early = [s for s in stops[current + 1:] if s.kind == "stories" and s.done]
    if early:
        stops = [s for s in stops if not any(s is e for e in early)]
        stops[current:current] = early
        current += len(early)
    for s in stops[current + 1:]:
        s.locked = not s.done
    return stops, current
