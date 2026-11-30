"""The quest path: starts where the letter game placed the child, goes on past the letters, and
locks only what is ahead and not yet done."""

from athena.mastery import UnitState
from athena.progression import SEQUENCE
from athena.quest import quest
from athena.stages import threshold


def _mastered(lang: str, n: int) -> dict[str, UnitState]:
    return {sig: UnitState("mastered") for sig in SEQUENCE[lang][:n]}


def test_a_new_child_starts_at_level_one_with_everything_ahead_locked():
    stops, current = quest("ne", {}, placed=1, story_size=1, sessions=[])
    assert stops[0].kind == "letters" and stops[0].n == 1 and current == 0
    assert all(s.locked for s in stops[1:])
    kinds = [s.kind for s in stops]
    assert kinds.index("stories") > kinds.index("letters") and kinds[-3:] == ["speed"] * 3


def test_a_placed_child_skips_the_levels_they_already_knew():
    total = len(SEQUENCE["ne"])
    units = _mastered("ne", threshold(5, total))  # knows enough for level 6
    stops, current = quest("ne", units, placed=6, story_size=1, sessions=[])
    assert stops[0].kind == "start" and stops[0].done and len(stops[0].units) == threshold(5, total)
    letters = [s.n for s in stops if s.kind == "letters"]
    assert letters[0] == 6  # no stops for levels 1-5
    # bigger stories that usually come at level 4 are still to reach, right after the start: open,
    # not locked, and not blocking the path; the child stands on level 6
    assert stops[1].kind == "stories" and stops[1].n == 2 and not stops[1].done and not stops[1].locked
    assert stops[current].kind == "letters" and stops[current].n == 6


def test_a_child_with_every_letter_goes_on_to_stories_and_speed():
    units = _mastered("en", len(SEQUENCE["en"]))
    sessions = [{"lang": "en", "at": i, "wcpm": w} for i, w in enumerate([18, 25, 41, 44])]
    stops, current = quest("en", units, placed=10, story_size=6, sessions=sessions)
    assert all(s.done for s in stops if s.kind in ("letters", "start", "stories"))
    speed = [s for s in stops if s.kind == "speed"]
    assert [s.done for s in speed] == [True, True, False]  # median of the last 3 readings: 41
    assert stops[current] is speed[2]


def test_bigger_stories_never_block_the_letters():
    total = len(SEQUENCE["ne"])
    units = _mastered("ne", threshold(5, total))  # letter levels 1-5 done, story size still 1
    stops, current = quest("ne", units, placed=1, story_size=1, sessions=[])
    assert stops[current].kind == "letters" and stops[current].n == 6
    behind = next(s for s in stops if s.kind == "stories" and s.n == 2)
    assert stops.index(behind) < current and not behind.done and not behind.locked


def test_bigger_stories_reached_early_move_behind_the_child():
    stops, current = quest("ne", {}, placed=1, story_size=2, sessions=[])  # bigger stories early
    stories = next(s for s in stops if s.kind == "stories" and s.n == 2)
    assert stops.index(stories) < current and stories.done and not stories.locked
    assert stops[current].kind == "letters" and stops[current].n == 1
    assert all(s.locked for s in stops[current + 1:])


def test_several_bigger_stories_reached_early_keep_their_order():
    stops, current = quest("ne", {}, placed=1, story_size=3, sessions=[])
    behind = [s.n for s in stops[:current] if s.kind == "stories"]
    assert behind == [2, 3]
    assert not any(s.kind == "stories" and s.done for s in stops[current + 1:])


def test_placement_is_stored_and_the_quest_endpoint_is_family_private(own, monkeypatch):
    from fastapi.testclient import TestClient

    import athena.api as api
    from athena.store import store

    c = TestClient(api.app)
    learner = store.get_learner("ram")
    for attr in ("units", "level", "history", "settings"):  # placement rewrites these: restore after
        monkeypatch.setattr(learner, attr, dict(getattr(learner, attr)))
    own(c, learner)
    tiers = api.diagnostic("ne", seed=api._seed(learner.id))
    r = c.post(f"/api/learners/{learner.id}/placement",
               json={"language": "ne", "responses": {card.id: True for t in tiers for card in t.cards}})
    assert r.status_code == 200
    assert learner.settings["placed_ne"] == api.stage_out("ne", learner.units["ne"]).n
    q = c.get(f"/api/learners/{learner.id}/quest/ne").json()
    assert q["stops"][q["current"]]["done"] is False or q["current"] == len(q["stops"]) - 1
    assert TestClient(api.app).get(f"/api/learners/{learner.id}/quest/ne").status_code == 404
