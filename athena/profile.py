"""Learner profile: what makes a story *theirs*. Fixed choices only.

Everything here reaches the model prompt, so nothing is free text except the name,
which is validated by script and length (athena/api.py). No exact location: a
general setting keeps PLAN §11 "avatar + first name only" intact.
"""

from typing import Literal

from athena.agents.planner import Theme

AnimalId = Literal["goat", "cat", "dog", "hen", "cow", "buffalo", "bird", "yak", "rabbit"]
FoodId = Literal["dal_bhat", "momo", "roti", "mango", "banana", "milk", "corn", "egg"]
SettingId = Literal["hills", "terai", "mountains", "city"]
StartId = Literal["beginner", "some", "reads"]
GenderId = Literal["boy", "girl", "unspecified"]  # Nepali past-tense verbs agree with gender
AgeId = Literal["4", "5", "6", "7", "8", "9", "10"]  # 10 = 10 or older; ages 4-10
LanguagesId = Literal["ne", "en", "both"]  # what the child is learning to read
ActivityId = Literal["kite", "football", "dancing", "drawing", "singing", "cycling"]
GoalId = Literal["5", "10", "15", "30", "60", "0"]  # daily time in minutes, set by the grown-up at onboarding; "0" = no limit
# It is also the daily time limit (settings.daily_minutes): one setting, not two (2026-11-23).

# The reading buddy is the child's favourite animal (one question, not two: 2026-11-29).
# animal -> (Nepali, English): pictured nouns (athena/agents/picture.py), "teach the ..."
BUDDIES: dict[str, tuple[str, str]] = {
    "goat": ("बाख्रा", "goat"), "cat": ("बिरालो", "cat"), "dog": ("कुकुर", "dog"),
    "hen": ("कुखुरा", "hen"), "cow": ("गाई", "cow"), "buffalo": ("भैंसी", "buffalo"),
    "bird": ("चरा", "bird"), "yak": ("याक", "yak"), "rabbit": ("खरायो", "rabbit"),
}


# The child's own picture (learner card, onboarding): 15 cartoon characters drawn once by
# scripts/make_avatars.py and shipped as static files (frontend/public/avatars/<id>.jpg).
AvatarId = Literal["unicorn", "frog", "panda", "fox", "red_panda", "crocodile", "gorilla", "whale", "tiger", "hippo",
                   "octopus", "rabbit", "hen", "monkey", "giraffe"]
AVATARS: dict[str, tuple[str, str]] = {
    "unicorn": ("युनिकर्न", "Unicorn"), "frog": ("भ्यागुतो", "Frog"), "panda": ("पान्डा", "Panda"),
    "fox": ("फ्याउरो", "Fox"), "red_panda": ("हाब्रे", "Red panda"), "crocodile": ("गोही", "Crocodile"),
    "gorilla": ("गोरिल्ला", "Gorilla"), "whale": ("ह्वेल", "Whale"), "tiger": ("बाघ", "Tiger"),
    "hippo": ("हिप्पो", "Hippo"), "octopus": ("अक्टोपस", "Octopus"), "rabbit": ("खरायो", "Rabbit"),
    "hen": ("कुखुरा", "Hen"), "monkey": ("बाँदर", "Monkey"), "giraffe": ("जिराफ", "Giraffe"),
}


def avatar_of(learner_id: str, chosen: str | None) -> str:
    """The chosen avatar, or a default picked steadily from the id (same every visit)."""
    if chosen in AVATARS:
        return chosen
    import hashlib

    ids = sorted(AVATARS)
    return ids[int(hashlib.sha256(learner_id.encode()).hexdigest(), 16) % len(ids)]


def avatar_url(learner_id: str, chosen: str | None) -> str:
    return f"/avatars/{avatar_of(learner_id, chosen)}.jpg"


def buddy(profile: dict) -> tuple[str, str]:
    """The child's reading buddy: their favourite animal (a cat if none)."""
    return BUDDIES.get(profile.get("favorite_animal", "cat"), BUDDIES["cat"])

# id -> (English for the image/theme, Nepali words most natural first, English story words)
ANIMALS: dict[str, tuple[str, list[str], list[str]]] = {
    "goat": ("goat", ["बाख्रा", "खसी", "बोका"], ["goat", "goats"]),
    "cat": ("cat", ["बिरालो"], ["cat", "cats"]),
    "dog": ("dog", ["कुकुर"], ["dog", "dogs"]),
    "hen": ("hen", ["कुखुरा"], ["hen", "hens"]),
    "cow": ("cow", ["गाई"], ["cow", "cows"]),
    "buffalo": ("water buffalo", ["भैंसी"], []),
    "bird": ("little bird", ["चरा"], ["bird", "birds"]),
    "yak": ("yak", ["याक"], ["yak"]),
    "rabbit": ("rabbit", ["खरायो"], ["rabbit", "rabbits"]),
}
FOODS: dict[str, tuple[str, list[str], list[str]]] = {
    # English words too (pilot 2026-11-23: with none, an English mango story came out about plums)
    "dal_bhat": ("dal bhat", ["भात", "दाल"], ["rice"]),
    "momo": ("momo dumplings", ["मोमो"], ["momo", "momos"]),
    "roti": ("roti", ["रोटी"], ["roti", "rotis"]),
    "mango": ("mangoes", ["आँप"], ["mango", "mangos"]),
    "banana": ("bananas", ["केरा"], ["banana", "bananas"]),
    "milk": ("a glass of milk", ["दूध"], ["milk"]),
    "corn": ("roasted corn", ["मकै"], ["corn"]),
    "egg": ("eggs", ["अण्डा"], ["egg", "eggs"]),
}
SETTINGS: dict[str, str] = {
    "hills": "a hill village in Nepal",
    "terai": "a farming village in the Terai plains of Nepal",
    "mountains": "a mountain village in Nepal",
    "city": "a neighbourhood in Kathmandu",
}
# start -> (Nepali preset, English preset, level)
STARTS: dict[str, tuple[str, str, int]] = {
    "beginner": ("ne_early", "en_satpin_sh", 1),
    "some": ("ne_basic", "en_p2", 1),
    "reads": ("ne_mid", "en_p3", 2),
}


def personal_themes(animal: str | None, food: str | None, activity: str | None = None) -> list[Theme]:
    """Themes built from the child's favourites (the planner keeps only readable ones)."""
    from athena.agents.planner import ACTIVITY_THEMES

    themes = [ACTIVITY_THEMES[activity]] if activity in ACTIVITY_THEMES else []
    if animal in ANIMALS:
        en, ne_words, en_words = ANIMALS[animal]
        themes.append(Theme(f"a day with the child's {en}", ne=[ne_words], en=[en_words] if en_words else []))
    if food in FOODS:
        en, ne_words, en_words = FOODS[food]
        themes.append(Theme(f"eating {en} with family", ne=[ne_words], en=[en_words] if en_words else []))
    return themes
