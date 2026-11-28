"""Maths progress for parents and teachers. Pure code over stored events.

  {"type": "maths",        "story_id": pid, "at", "lang", "sentences", "a", "b", "op", "source"}
  {"type": "maths_answer", "story_id": pid, "at", "answer", "correct", "try"}

Every number here is computed from what the child tapped; the server decided "correct".
Mistake kinds are named only when the arithmetic shows them:
  off_by_one      answer one away from the right one (a counting slip)
  wrong_operation added when the problem took away, or took away when it added,
                  or added the two numbers when the problem multiplied (3 groups of 4 -> 7)
  one_group_off   multiplying: one group too many or too few (3 groups of 4 -> 8 or 16)

Maths has its own level per language (athena.maths.LEVELS: 1 = adding to 5, 2 = +/- to 10,
3 = +/- to 20, 4 = +/- to 50, 5 = +/- to 100, 6 = equal groups, times tables to 5), separate from reading: a strong reader can still
be new to sums. The starting level comes from placement and age (athena.start).
"""

DAY = 86400.0
MIN_FOR_STRUGGLE = 3  # problems of one kind before we call it hard
STRUGGLE_BELOW = 0.5  # first-try rate
UP_WINDOW, UP_NEEDED = 5, 4  # 4 of the last 5 right on the first try -> harder sums
DOWN_RUN = 3  # 3 in a row not right on the first try -> easier sums
MAX_LEVEL = 6
PROBLEM_CAP_S = 180  # a problem left open counts for at most this toward daily time


SLOW_S = {1: 40, 2: 50, 3: 60, 4: 75, 5: 90, 6: 90}  # first try right but after this long (reading included): "slow"


MUL = "×"  # a groups of b each: a × b


def answer_of(a: int, op: str, b: int) -> int:
    """The one place an answer is computed (+, -, ×)."""
    if op == "+":
        return a + b
    if op == MUL:
        return a * b
    return a - b


def first_try_result(correct: bool, secs: float, level: int) -> bool | None:
    """True: right and fluent. False: a miss. None: right but slow, so neutral: it neither
    moves the level up nor counts as a miss (response time, not just answers)."""
    if not correct:
        return False
    return True if secs <= SLOW_S.get(level, 60) else None


def next_maths_level(level: int, recent: list[bool | None]) -> int:
    """recent: first-try results at the current level, oldest first. Reset on a change.
    Up: 4 of the last 5 right AND fluent. Down: 3 misses in a row (slow-right is not a miss)."""
    if len(recent) >= DOWN_RUN and all(x is False for x in recent[-DOWN_RUN:]):
        return max(1, level - 1)
    if len(recent) >= UP_WINDOW and sum(x is True for x in recent[-UP_WINDOW:]) >= UP_NEEDED:
        return min(MAX_LEVEL, level + 1)
    return level


def maths_seconds_today(records: list[dict], now: float, same_day) -> float:
    """Time on maths today: from showing each problem to its last tap, capped. The newest
    problem, if not answered yet, counts until now (also capped)."""
    secs = 0.0
    for i, r in enumerate(records):  # newest first
        if not same_day(r["at"], now):
            continue
        end = r["last_at"] if r["answers"] else (now if i == 0 else r["at"])
        secs += min(max(0.0, end - r["at"]), PROBLEM_CAP_S)
    return secs


def fold_maths(events: list[dict]) -> list[dict]:
    """Events (in write order) -> one record per problem, newest first."""
    records: dict[str, dict] = {}
    for e in events:
        pid = e.get("story_id")
        if e.get("type") == "maths":
            a, b, op = e["a"], e["b"], e["op"]
            records[pid] = {
                "id": pid, "at": e["at"], "lang": e["lang"], "sentences": e.get("sentences", []),
                "a": a, "b": b, "op": op, "answer": answer_of(a, op, b),
                "source": e.get("source", ""), "level": e.get("level"), "answers": [], "solved": False,
                "last_at": e["at"], "cat_answer": e.get("cat_answer"), "judged_right": None, "secs": None,
            }
        elif e.get("type") == "maths_judge" and pid in records:
            records[pid]["judged_right"] = bool(e.get("judged_right"))
        elif e.get("type") == "maths_answer" and pid in records:
            r = records[pid]
            r["answers"].append(e["answer"])
            if len(r["answers"]) == 1:
                r["secs"] = e.get("secs")
            r["last_at"] = e.get("at", r["last_at"])
            r["solved"] = r["solved"] or bool(e.get("correct"))
    for r in records.values():
        r["first_try"] = bool(r["answers"]) and r["answers"][0] == r["answer"]
        r["mistakes"] = [k for x in r["answers"] if x != r["answer"] for k in [mistake_kind(r, x)] if k]
    return sorted(records.values(), key=lambda r: r["at"], reverse=True)


def mistake_kind(r: dict, given: int) -> str | None:
    if r["op"] == MUL:
        if given == r["a"] + r["b"] and given != r["answer"]:
            return "wrong_operation"
        if abs(given - r["answer"]) == r["b"] and r["b"] > 1:
            return "one_group_off"
        return "off_by_one" if abs(given - r["answer"]) == 1 else None
    other = r["a"] - r["b"] if r["op"] == "+" else r["a"] + r["b"]
    if given == other and other != r["answer"]:
        return "wrong_operation"
    if abs(given - r["answer"]) == 1:
        return "off_by_one"
    return None


def _rate(rs: list[dict]) -> float | None:
    tried = [r for r in rs if r["answers"]]
    return round(sum(r["first_try"] for r in tried) / len(tried), 2) if tried else None


def summarize_maths(records: list[dict], lang: str, now: float, level: int = 1, days: int = 7, recent: int = 10) -> dict:
    rs = [r for r in records if r["lang"] == lang]
    week = [r for r in rs if r["at"] >= now - days * DAY]
    per_day = [0] * days
    for r in week:
        i = days - 1 - int((now - r["at"]) // DAY)
        if 0 <= i < days:
            per_day[i] += 1
    by_op = {}
    for op in ("+", "-", MUL):
        mine = [r for r in rs if r["op"] == op and r["answers"]]
        by_op[op] = {"problems": len(mine), "first_try": _rate(mine)}
    struggling = [op for op, s in by_op.items()
                  if s["problems"] >= MIN_FOR_STRUGGLE and (s["first_try"] or 0) < STRUGGLE_BELOW]
    mistakes: dict[str, int] = {}
    for r in rs:
        for k in r["mistakes"]:
            mistakes[k] = mistakes.get(k, 0) + 1
    return {
        "lang": lang,
        "level": level,
        "total": len(rs),
        "week": {
            "problems": len(week),
            "answered": sum(1 for r in week if r["answers"]),
            "solved": sum(1 for r in week if r["solved"]),
            "first_try": _rate(week),
            "per_day": per_day,
        },
        "all_first_try": _rate(rs),
        "by_op": by_op,
        "struggling": struggling,
        "mistakes": mistakes,
        "cat_checks": {"judged": sum(1 for r in rs if r["judged_right"] is not None),
                       "right": sum(1 for r in rs if r["judged_right"])},
        "largest_solved": max((r["answer"] for r in rs if r["first_try"]), default=None),
        "recent": [
            {k: r[k] for k in ("id", "at", "sentences", "a", "b", "op", "answer", "answers", "solved", "first_try", "secs")}
            for r in rs[:recent]
        ],
    }
