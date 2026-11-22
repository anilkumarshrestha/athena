"""Letter Map: ten islands that are the ten reading levels, covering the teaching order once."""

from athena.letter_map import letter_map
from athena.mastery import UnitState
from athena.progression import SEQUENCE
from athena.stages import stage


def test_islands_cover_the_teaching_order_once():
    for lang in ("ne", "en"):
        islands, _ = letter_map(lang, {})
        assert len(islands) == 10
        assert [u for i in islands for u, _ in i.units] == list(SEQUENCE[lang])  # nothing learned yet: teaching order
        assert all(i.units for i in islands)  # no empty island


def test_letters_learned_out_of_order_still_fill_the_islands_behind():
    order = SEQUENCE["ne"]
    late = order[len(order) // 2 : len(order) // 2 + 14]  # 14 letters from the middle, learned first
    units = {sig: UnitState("mastered") for sig in late}
    islands, current = letter_map("ne", units)
    assert current == stage("ne", units).n == 3
    assert islands[0].done and islands[1].done  # full behind the child, whatever the order
    assert sorted(u for i in islands for u, _ in i.units) == sorted(order)


def test_a_letter_sitting_out_shows_as_practising():
    units = {SEQUENCE["ne"][0]: UnitState("excluded")}
    islands, _ = letter_map("ne", units)
    assert islands[0].units[0] == (SEQUENCE["ne"][0], "practicing")


def test_the_child_stands_on_their_reading_level_and_states_come_from_mastery():
    order = SEQUENCE["ne"]
    units = {sig: UnitState("mastered") for sig in order[: len(order) // 3]}
    units[order[len(order) // 3]] = UnitState("practicing")
    islands, current = letter_map("ne", units)
    assert current == stage("ne", units).n == 4
    assert islands[0].done and islands[2].done and not islands[3].done
    assert dict(islands[3].units)[order[len(order) // 3]] == "practicing"
    assert all(st == "unseen" for _, st in islands[9].units)


def test_map_endpoint_is_private_to_the_family(own):
    from fastapi.testclient import TestClient

    import athena.api as api
    from athena.store import store

    c = TestClient(api.app)
    learner = store.get_learner("sita")
    own(c, learner)
    r = c.get(f"/api/learners/{learner.id}/map/ne").json()
    assert len(r["islands"]) == 10 and r["current"] == learner_out_level(learner)
    assert TestClient(api.app).get(f"/api/learners/{learner.id}/map/ne").status_code == 404


def learner_out_level(learner):
    return stage("ne", learner.units.get("ne", {})).n
