"""How a child has grown (UX_AUDIT P1: parents could not see improvement). Pure code over what
the app already stores; no snapshots needed, so it works for every child from their first day.

Every closed reading records which letters changed ([unit, before, after]). Starting from the
child's letters now and undoing those changes, newest first, gives how many letters they had
mastered after each reading, back to where the letter game placed them. Reading level follows
from that count (the same thresholds as athena/stages.py). Reading speed: words correct a minute,
the first readings against the latest. The benchmark is a guide, labelled as one: Nepali 45 a
minute (Nepal's grade-3 benchmark, UX_AUDIT §2), English 60 (end of grade 1, Hasbrouck & Tindal).
"""

import time
from datetime import datetime
from statistics import median

from athena.mastery import UnitState
from athena.progression import SEQUENCE
from athena.stages import LEVELS, threshold

BENCHMARK = {"ne": 45, "en": 60}  # words correct a minute: a guide, not a test
K = 3  # readings averaged at each end


def level_of(language: str, mastered: int) -> int:
    total = len(SEQUENCE[language])
    return max(k for k in range(LEVELS) if mastered >= threshold(k, total)) + 1


def growth(language: str, units: dict[str, UnitState], sessions: list[dict], now: float | None = None) -> dict:
    now = now or time.time()
    order = set(SEQUENCE[language])
    ss = sorted((s for s in sessions if s.get("lang") == language), key=lambda s: s.get("at", 0))
    m = {u for u, st in units.items() if st.state == "mastered"} & order
    after: list[int] = []  # mastered after each reading, filled newest first
    for s in reversed(ss):
        after.append(len(m))
        for u, before, now_state in s.get("changes", []):
            if now_state == "mastered":
                m.discard(u)
            if before == "mastered" and u in order:
                m.add(u)
    after.reverse()
    start = len(m)
    # one point per day (the day's last reading): the line parents see
    # plus that day's reading speed and accuracy (median of the day's readings), for the speed line
    days: dict[str, dict] = {}
    speeds: dict[str, list[float]] = {}
    accs: dict[str, list[float]] = {}
    for s, n in zip(ss, after):
        d = datetime.fromtimestamp(s["at"]).date().isoformat()
        days[d] = {"day": d, "mastered": n, "level": level_of(language, n)}
        if s.get("wcpm"):
            speeds.setdefault(d, []).append(s["wcpm"])
        if s.get("accuracy") is not None:
            accs.setdefault(d, []).append(s["accuracy"])
    for d, p in days.items():
        p["wcpm"] = round(median(speeds[d]), 1) if d in speeds else None
        p["accuracy"] = round(median(accs[d]), 2) if d in accs else None
    reads = [s["wcpm"] for s in ss if s.get("wcpm")]
    now_count = after[-1] if after else start
    return {
        "readings": len(ss),
        "since": ss[0]["at"] if ss else None,
        "start": {"mastered": start, "level": level_of(language, start)},
        "now": {"mastered": now_count, "level": level_of(language, now_count)},
        "total": len(SEQUENCE[language]),
        "speed_start": round(median(reads[:K]), 1) if reads else None,
        "speed_now": round(median(reads[-K:]), 1) if reads else None,
        "benchmark": BENCHMARK.get(language, 60),
        "timeline": list(days.values()),
    }
