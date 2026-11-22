"""The child's Letter Map (UX_AUDIT §5, DESIGN.md §6.14): what each reading level contains.

The reading level (stages.py) counts mastered letters against ten equal steps of the teaching
order. The map lays out this child's own way through those letters and cuts it at the same
thresholds into ten islands: the letters they have mastered first, then the ones they are
practising, then the rest in teaching order (the planner may introduce them a little
differently, by unlock value). So the islands behind the child are always full, the child stands
on the island of their level, and the islands ahead show what is still to learn. Pure code.
"""

from dataclasses import dataclass

from athena.mastery import UnitState
from athena.progression import SEQUENCE
from athena.stages import LEVELS, stage, threshold


@dataclass(frozen=True)
class Island:
    n: int  # 1..10, the reading level it belongs to
    units: list[tuple[str, str]]  # (signature, state) in teaching order; unseen if never met
    done: bool  # every letter on it mastered


def letter_map(language: str, units: dict[str, UnitState]) -> tuple[list[Island], int]:
    """The ten islands, and the island the child is on (their reading level)."""
    order = SEQUENCE[language]
    total = len(order)
    # A letter sitting out a story after a slip is still being learned: to the child, "practising".
    state = {s: ("practicing" if units[s].state == "excluded" else units[s].state) if s in units else "unseen" for s in order}
    rank = {"mastered": 0, "practicing": 1, "unseen": 2}
    path = sorted(order, key=lambda s: rank[state[s]])  # stable: teaching order within each group
    cuts = [threshold(i, total) for i in range(LEVELS)] + [total]
    islands = []
    for i in range(LEVELS):
        states = [(s, state[s]) for s in path[cuts[i]:cuts[i + 1]]]
        islands.append(Island(i + 1, states, bool(states) and all(st == "mastered" for _, st in states)))
    return islands, stage(language, units).n
