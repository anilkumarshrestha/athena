"""The reading buddy is the child's favourite animal: one question, not two."""

from typing import get_args

from athena.agents.picture import concrete_noun
from athena.profile import ANIMALS, BUDDIES, AnimalId, buddy


def test_buddy_is_the_favourite_animal():
    assert buddy({"favorite_animal": "yak"}) == ("याक", "yak")
    assert buddy({"favorite_animal": "rabbit", "buddy": "dog"}) == ("खरायो", "rabbit")  # an old buddy is ignored
    assert buddy({}) == ("बिरालो", "cat")


def test_every_animal_can_be_a_pictured_buddy():
    assert set(get_args(AnimalId)) == set(ANIMALS) == set(BUDDIES)
    for ne, _ in BUDDIES.values():
        assert concrete_noun("ne", ne) == ne
