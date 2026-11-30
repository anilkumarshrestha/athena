"""Where a child starts (pilot 2026-11-23): class 2-3 children who did well in the letter game
still got the smallest stories and "add up to 5". The start is now the letter game's result
(including reading sentences, and how fast) with the child's age as a floor: placement can
raise the start, never lower it below what a child that age can surely do.

  story size  age 8 -> at least 2, age 9+ -> at least 3
  maths       age 7 -> at least 2, age 8+ -> at least 3; and with the story size:
              size 2 -> 2, size 3-4 -> 3, size 5+ -> 4
"""

from athena.maths_progress import MAX_LEVEL as MATHS_MAX
from athena.progression import LEVELS

STORY_FLOOR = {8: 2, 9: 3, 10: 3}  # age -> minimum story size
MATHS_FLOOR = {7: 2, 8: 3, 9: 3, 10: 3}  # age -> minimum maths level
MATHS_FROM_STORY = {1: 1, 2: 2, 3: 3, 4: 3, 5: 4, 6: 4}


def _age(age: str | int | None) -> int | None:
    try:
        return int(str(age).rstrip("+")) if age is not None else None
    except ValueError:
        return None


def start_levels(placed_size: int, age: str | int | None) -> tuple[int, int]:
    """(story size, maths level) to start at."""
    a = _age(age)
    story = max(placed_size, STORY_FLOOR.get(a, 1) if a else 1)
    story = min(story, max(LEVELS))
    maths = max(MATHS_FROM_STORY.get(story, 1), MATHS_FLOOR.get(a, 1) if a else 1)
    return story, min(maths, MATHS_MAX)
