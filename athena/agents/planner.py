"""Planner: picks theme, focus units and the word bank the writer should draw from.

Deterministic (seeded RNG). No model call: the plan is cheap and must be explainable.

Themes carry their key nouns. Eval showed theme words were the main source of
Nepali violations (goat -> बाख्रा needs ख्र, kite -> चङ्गा needs ङ्ग), so the planner
only picks themes whose key things the child can read, and tells the writer which
spelling to use and which to avoid.
"""

import random
from dataclasses import dataclass, field

from athena.lexicon import decodable_words, verifier_for
from athena.models import Language, StoryPlan


@dataclass(frozen=True)
class Theme:
    text: str
    # Each group is one key thing in the theme, as alternative words (first = most natural).
    ne: list[list[str]] = field(default_factory=list)
    en: list[list[str]] = field(default_factory=list)


THEMES = [
    Theme("helping mother cook dal bhat in the kitchen", ne=[["आमा"], ["भात", "दाल"]], en=[["mum", "dad"], ["pot", "pan", "cook"]]),
    Theme("a goat that wanders off in the village", ne=[["बाख्रा", "खसी", "बोका"]], en=[["goat", "goats"]]),
    Theme("flying a kite on the rooftop during Dashain", ne=[["चङ्गा"]], en=[["kite", "kites"]]),
    Theme("a rainy day walk to school", ne=[["पानी", "झरी"], ["स्कुल", "बाटो"]], en=[["rain", "wet"]]),
    Theme("feeding the hens in the morning", ne=[["कुखुरा"]], en=[["hen", "hens"]]),
    Theme("a picnic by the river with family", ne=[["खोला", "नदी"]], en=[["picnic", "pond"]]),
    Theme("grandmother telling a story in the evening", ne=[["हजुरआमा"]]),
    Theme("planting maize in the field", ne=[["मकै"], ["खेत", "बारी"]], en=[["corn"], ["farm", "land"]]),
    Theme("a cat and a dog who become friends", ne=[["बिरालो"], ["कुकुर"]], en=[["cat", "cats"], ["dog", "dogs"]]),
    Theme("going to the market with father", ne=[["बजार", "पसल"], ["बुबा", "बाबा"]], en=[["dad"], ["shop", "shops"]]),
    Theme("seeing the mountains on a clear morning", ne=[["हिमाल", "पहाड", "डाँडा"]], en=[["hill", "hills"]]),
    Theme("a little bird building a nest", ne=[["चरा"]], en=[["nest", "nests"]]),
    # Themes a beginner can read early (s a t p i n m d): before these, English Sita had ONE
    # readable theme and every story was dad + pan. Natural word first, early spelling after.
    Theme("sailing a paper boat on the stream", ne=[["डुंगा"]], en=[["boat", "ship"]]),
    Theme("drinking hot tea with grandparents", ne=[["चिया"]], en=[["tea", "sip"]]),
    Theme("playing in the sand by the river", ne=[["बालुवा"]], en=[["sand"]]),
    Theme("an afternoon nap on the mat", ne=[["चकटी"]], en=[["nap", "naps"], ["mat", "mats"]]),
    Theme("picking mint in the garden", ne=[["पुदिना"]], en=[["mint"]]),
    Theme("drawing a map of the village", ne=[["नक्सा"]], en=[["map", "maps"]]),
]
_BY_TEXT = {t.text: t for t in THEMES}

# The child's favourite thing to do (onboarding): personal themes, used like favourite animal/food.
ACTIVITY_THEMES: dict[str, Theme] = {
    "kite": Theme("flying a kite with friends", ne=[["चङ्गा"]], en=[["kite", "kites"]]),
    "football": Theme("playing football with friends", ne=[["बल", "फुटबल"]], en=[["ball", "kick"]]),
    "dancing": Theme("dancing together at a festival", ne=[["नाच", "नाच्न"]], en=[["dance", "hop"]]),
    "drawing": Theme("drawing a picture", ne=[["चित्र"]], en=[["pen", "pens"]]),
    "singing": Theme("singing songs with family", ne=[["गीत"]], en=[["song", "sing"]]),
    "cycling": Theme("riding a bicycle on the path", ne=[["साइकल"]], en=[["bike"]]),
}

# For the "pick your story" tiles: (Nepali label, English label, picture noun). The child picks
# by picture; labels are for the adult. Picture nouns are concrete nouns (no people drawn).
THEME_TILES: dict[str, tuple[str, str, str]] = {
    "helping mother cook dal bhat in the kitchen": ("दाल भात पकाउने", "Cooking dal bhat", "भात"),
    "a goat that wanders off in the village": ("हराएको खसी", "The lost goat", "खसी"),
    "flying a kite on the rooftop during Dashain": ("चङ्गा उडाउने", "Flying a kite", "चङ्गा"),
    "a rainy day walk to school": ("पानी पर्दा स्कुल", "Rainy walk to school", "पानी"),
    "feeding the hens in the morning": ("कुखुरालाई दाना", "Feeding the hens", "कुखुरा"),
    "a picnic by the river with family": ("खोला किनारमा", "Picnic by the river", "खोला"),
    "grandmother telling a story in the evening": ("हजुरआमाको कथा", "Grandma's story", "घर"),
    "planting maize in the field": ("मकै रोप्ने", "Planting maize", "मकै"),
    "a cat and a dog who become friends": ("बिरालो र कुकुर", "Cat and dog", "बिरालो"),
    "going to the market with father": ("बुबासँग बजार", "Market with dad", "बजार"),
    "seeing the mountains on a clear morning": ("हिमाल हेर्ने", "Seeing the mountains", "हिमाल"),
    "a little bird building a nest": ("चराको गुँड", "A bird's nest", "चरा"),
    "sailing a paper boat on the stream": ("कागजको डुंगा", "Paper boat", "पानी"),
    "drinking hot tea with grandparents": ("हजुरबुबा हजुरआमासँग चिया", "Tea with grandparents", "चिया"),
    "playing in the sand by the river": ("बालुवामा खेल", "Playing in the sand", "बालुवा"),
    "an afternoon nap on the mat": ("चकटीमा निदाउने", "Nap on the mat", "घर"),
    "picking mint in the garden": ("पुदिना टिप्ने", "Picking mint", "बारी"),
    "drawing a map of the village": ("गाउँको नक्सा", "Village map", "किताब"),
    "flying a kite with friends": ("साथीसँग चङ्गा", "Kite with friends", "चङ्गा"),
    "playing football with friends": ("फुटबल खेल्ने", "Playing football", "बल"),
    "dancing together at a festival": ("चाडमा नाच", "Dancing at a festival", "घर"),
    "drawing a picture": ("चित्र बनाउने", "Drawing a picture", "किताब"),
    "singing songs with family": ("गीत गाउने", "Singing songs", "घर"),
    "riding a bicycle on the path": ("साइकल चलाउने", "Riding a bike", "बाटो"),
}


def tile_for(theme: Theme) -> tuple[str, str, str]:
    """(ne label, en label, picture noun) for a theme, personal ones included."""
    if theme.text in THEME_TILES:
        return THEME_TILES[theme.text]
    noun = theme.ne[0][0] if theme.ne and theme.ne[0] else "घर"
    if theme.text.startswith("eating "):  # favourite food: "eating dal bhat with family"
        en = theme.text.removeprefix("eating ").removesuffix(" with family")
        return (f"{noun} खाने", f"Eating {en}", noun)
    if "the child's " in theme.text:  # favourite animal: "a day with the child's goat"
        return (f"मेरो {noun}", f"My {theme.text.split('the child' + chr(39) + 's ')[-1]}", noun)
    return (theme.text, theme.text, noun)


def readable_themes(language: Language, mastery: frozenset[str], personal: list[Theme] | None = None) -> list[Theme]:
    return [t for t in [*(personal or []), *THEMES] if _resolve(t, language, mastery)[0]]


def base_theme(theme_text: str) -> str:
    """Theme without the ", in <setting>" suffix the planner adds."""
    return theme_text.split(", in ")[0]

WORD_BANK_MAX = 150

# Words a natural little story leans on. Above WORD_BANK_MAX the bank is a sample, and without these
# the writer reached for odd words instead ("Sita meets Mum back", pilot 2026-11-24): kept if readable.
EN_STORY_WORDS = frozenset(
    "the a and is it in on to at up of was can has had will not but so then then with for her his she he "
    "they we I you said says sees saw looks looked gets got runs ran sits sat likes helps help finds found "
    "wants needs is are big little good glad sad fun hot wet back down out yes no Mum Mom Dad".split()
)

# Familiar mini-plots, so a story is a story and not readable words strung together (2026-11-27:
# most English stories graded "no plot"). The writer tells one with words the child can read.
PLOTS = (
    "something is lost; they look in one place, then another; they find it; they are glad",
    "an animal is hungry; the child brings it food it likes; it eats; it is happy",
    "someone needs help with a job; the child helps; the job is done; they say thank you",
    "the child and a family member make or cook something together, step by step; then they share it",
    "the child has something good; a friend or animal has none; the child shares; both are happy",
    "rain or wind comes; they run inside or under something; it stops; they go out and play",
    "they play a game; the ball (or toy) goes far away; they go and get it; they play again",
    "the child wants to do something but it is hard; they try again; this time they can do it",
)
PERSONAL_SHARE = 0.6
FRIEND_SHARE = 0.5  # stories with one of the child's best friends in them


def _resolve(theme: Theme, language: Language, mastery: frozenset[str]) -> tuple[bool, list[str], list[str]]:
    """(every key thing readable?, readable key words to use, natural words to avoid).
    A personal theme with no words in this language is not readable: the writer would have to
    swap the thing for whatever it can spell (pilot: mango became plum)."""
    v = verifier_for(language, mastery)
    use, avoid, ok = [], [], True
    groups = getattr(theme, language)
    if not groups and (theme.ne or theme.en):  # has key things, but none in this language
        return False, [], []
    for group in groups:
        readable = [w for w in group if v.verify(w).ok]
        if readable:
            use.append(readable[0])
            if readable[0] != group[0]:
                avoid.append(group[0])
        else:
            ok = False
            avoid.extend(group)
    return ok, use, avoid


def plan(
    language: Language,
    mastery: frozenset[str],
    learner_name: str,
    theme: str | None = None,
    target_units: list[str] | None = None,
    seed: int | None = None,
    level: int = 2,
    personal: list[Theme] | None = None,
    setting: str | None = None,
    child_gender: str = "unspecified",
    avoid: frozenset[str] = frozenset(),
    recent: frozenset[str] = frozenset(),
    recent_titles: list[str] | None = None,
    revisit_words: list[str] | None = None,
    friends: list[dict] | None = None,
) -> StoryPlan:
    """personal: themes from the child's favourites, preferred when readable.
    setting: where the child lives, e.g. "a hill village in Nepal" (story + picture).
    recent: base themes of the child's last stories, skipped when another theme is readable.
    revisit_words: readable words the child misread recently, kept in the word bank.
    friends: best friends named in this language [{"name", "gender"}]; one joins some stories."""
    rng = random.Random(seed)

    # explicit theme (e.g. the child picked it): honour it, personal ones included. Only a theme we
    # offer: free text would go straight into the writer and the (unscreened) picture prompt.
    picked = next((t for t in [*(personal or []), *THEMES] if t.text == theme), None) if theme else None
    if picked is not None and picked.text in avoid:
        picked = None  # parent said no
    if picked is not None:
        chosen = picked
        if not _resolve(chosen, language, mastery)[0]:
            # its key thing can't be read (any more): another readable theme, never "a story about
            # mangoes, but don't write mango"
            fallback = [t for t in [*(personal or []), *THEMES] if _resolve(t, language, mastery)[0]]
            chosen = rng.choice(fallback) if fallback else chosen
    else:
        mine = [t for t in personal or [] if _resolve(t, language, mastery)[0]]
        mine = [t for t in mine if t.text not in recent] or mine  # no repeats, unless nothing else fits
        allowed_themes = [t for t in THEMES if t.text not in avoid] or THEMES  # parent's "avoid" list
        readable = [t for t in allowed_themes if _resolve(t, language, mastery)[0]]
        readable = [t for t in readable if t.text not in recent] or readable
        # Favourites most of the time; general themes keep it from getting repetitive.
        chosen = rng.choice(mine) if mine and rng.random() < PERSONAL_SHARE else rng.choice(readable or allowed_themes)
    _, key_words, avoid_words = _resolve(chosen, language, mastery)
    theme_text = f"{chosen.text}, in {setting}" if setting else chosen.text

    words = decodable_words(language, mastery)
    revisit = [w for w in revisit_words or [] if w]
    if not target_units:
        pool = sorted(u for u in mastery if not u.startswith("w:"))
        target_units = rng.sample(pool, min(3, len(pool)))

    if len(words) > WORD_BANK_MAX:
        # keep key words and every word that exercises a target unit, fill the rest at random
        targets = [u.split(":", 1)[1] for u in target_units]
        story = [w for w in words if w in EN_STORY_WORDS] if language == "en" else []
        focus = [w for w in words if w in key_words or any(t in w for t in targets)]
        keep = list(dict.fromkeys(revisit + story))  # always kept: misread words + common story words
        focus_set = set(focus) | set(keep)
        rest = [w for w in words if w not in focus_set]
        rng.shuffle(focus)
        rng.shuffle(rest)
        words = sorted(set(keep) | set((focus + rest)[: WORD_BANK_MAX - len(keep)]))
    else:
        words = sorted(set(words) | set(revisit))

    return StoryPlan(
        language=language,
        learner_name=learner_name,
        theme=theme_text,
        key_words=key_words,
        avoid_words=avoid_words,
        target_units=list(target_units),
        level=level,
        child_gender=child_gender,
        word_bank=words,
        mastery=sorted(mastery),
        revisit_words=revisit,
        recent_titles=list(recent_titles or []),
        friends=_friend(friends, rng),
        # three to choose from: the writer picks one it can tell with these letters (a rain plot needs
        # पानी पर्यो, which a small Nepali set can't spell). Size 1 is one character, a pattern repeated.
        plot=" | ".join(rng.sample(PLOTS, 3)) if level >= 2 else "",
    )


def _friend(friends: list[dict] | None, rng: random.Random) -> list[dict]:
    """One best friend, some of the time: a small prompt, and not every story the same."""
    named = [f for f in friends or [] if f.get("name")]
    if not named or rng.random() >= FRIEND_SHARE:
        return []
    f = rng.choice(named)
    return [{"name": f["name"], "gender": f.get("gender", "unspecified")}]
