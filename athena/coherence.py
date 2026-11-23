"""Does the story make sense? (pilot 2026-11-23: some stories were "random words").

Answered by the one review call (athena/review.py) that also screens safety. Fails open: an outage
never holds a story back; a "no" only ever asks the writer for a rewrite.
"""

from athena import review


def check(language: str, title: str, sentences: list[str], theme: str = "") -> tuple[bool, str]:
    """(makes sense?, reason)."""
    r = review.review(language, title, sentences)
    return r.makes_sense, r.sense_reason
