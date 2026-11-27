"""Fixed spoken instructions for children who can't read them yet (UX_AUDIT §7, P3).

Every child instruction is spoken; text is the third channel after voice and picture. Only
these fixed lines are ever sent to TTS (no open voice service). Each line is the exact text the
screen shows, so tests/test_phrases.py checks that it still appears in frontend/src.
Child lines are warm and polite (native review 2026-11-23): instructions use -नुस् (सुन्नुस्, छान्नुस्). Shipped as audio by scripts/warm_sounds.py.
"""

from typing import Literal

Lang = Literal["ne", "en"]

# key -> the line, per language. Keys are the API surface (/api/phrase/{lang}/{key}).
CHILD: dict[str, dict[str, str]] = {
    "ne": {
        # clap the word
        "clap_intro": "शब्दको हरेक टुक्रामा तालीको चित्र एक पटक थिच्नुस्। हेर्नुस्!",
        "your_turn": "अब तिम्रो पालो!",
        "read_turn": "अब तिम्रो पालो। माइक बटन थिचेर पढ्नुस्।",  # after "read to me"
        # onboarding: the buddy asks, one question per screen (AddLearner STEPS)
        "ob_hello": "नमस्ते! म तिम्रो पढ्ने साथी। सँगै पढौँ!",
        "ob_name": "तिम्रो नाम के हो?",
        "ob_avatar": "आफ्नो चित्र छान्नुस्!",
        "ob_gender": "तिमी छोरा कि छोरी?",
        "ob_age": "तिमी कति वर्षको भयौ?",
        "ob_languages": "कुन भाषा पढ्न सिक्ने?",
        "ob_animal": "तिमीलाई कुन जनावर मन पर्छ?",
        "ob_food": "कुन खाना मन पर्छ?",
        "ob_activity": "के गर्न मन पर्छ?",
        "ob_friends": "तिम्रा मिल्ने साथी को को हुन्?",
        "ob_setting": "तिमी कहाँ बस्छौ?",
        "ob_buddy": "आफ्नो पढ्ने साथी छान्नुस्!",
        "ob_goal": "दिनमा कति बेर पढ्ने?",
        "ob_done": "सबै तयार! अब तिमीले कुन अक्षर चिन्छौ, हेरौँ।",
        # finding your way
        "who_reading": "आज को पढ्छ?",
        "which_story": "आज कुन कथा पढ्ने?",
        "listen_tap": "सुन्नुस्, अनि त्यही अक्षर छान्नुस्।",
        # after a reading
        "bigger_stories": "अब अलि ठूला कथा!",
        "new_letters": "नयाँ अक्षर! पढ्न सक्छौ।",
        "practise_these": "अझ अभ्यास गरौँ:",
        # the parent's daily limit (TimeUp)
        "limit_read": "आजलाई यति नै! भोलि फेरि पढौँ।",
        "limit_play": "आजलाई यति नै! भोलि फेरि खेलौँ।",
        # maths: the buddy's lines and feedback
        "maths_well_done": "धेरै राम्रो!",
        "maths_bigger": "अब ठूला अङ्क!",
        "maths_am_i_right": "ठीक हो?",
        "maths_cat_right": "हो! मैले ठीक भनेँ। धन्यवाद!",
        "maths_cat_wrong": "हो, मैले गल्ती गरेँ! अब देखाउनुस् त!",
        "maths_count_see": "सँगै गनेर हेरौँ।",
        # teach the buddy
        "teach_hello": "म यो कथा पढ्छु। मेरो गल्ती समात्न सक्छौ?",
        "teach_not_this": "यो त मैले ठीक पढेँ जस्तो लाग्छ। फेरि सुन्नुस्!",
        "teach_done": "तिमी राम्रो शिक्षक हौ!",
        "teach_tap": "मैले कुन शब्दमा गल्ती गरेँ? थिच्नुहोस्!",  # after the buddy has read the story
        # today's reading: warm-up -> story -> one game -> done for today (UX-D)
        "today_go": "आजको पढाइ!",
        "warm_up": "तयार हुऔँ! अक्षर छोएर सुन्नुस्।",
        "done_today": "आज राम्रो पढ्यौ!",
        # the quest path and the play screen
        "quest_locked": "पहिले यो सक्नुस्!",  # native review: "सक!" is curt, even to a child
        "stop_up": "नयाँ ठाउँ पुग्यौ!",
        "play_title": "हामी के खेल्ने त?",
        # after a story: did they understand? (UX-G, questions.py)
        "q_title": "कथामा के भयो?",
        "look_back": "सँगै फेरि हेरौँ।",
        "listen_first": "पहिले सँगै कथा सुनौँ।",  # a hard reading: hear the story, then the questions
    },
    "en": {
        "clap_intro": "Tap the clap icon once for each part of the word. Watch!",
        "your_turn": "Now you!",
        "read_turn": "Now it's your turn. Press the mic button and read.",
        "ob_hello": "Hi! I'm your reading buddy. Let's read together!",
        "ob_name": "What's your name?",
        "ob_avatar": "Pick your picture!",
        "ob_gender": "Are you a boy or a girl?",
        "ob_age": "How old are you?",
        "ob_languages": "Which language will you learn to read?",
        "ob_animal": "Which animal do you like best?",
        "ob_food": "Which food do you like best?",
        "ob_activity": "What do you love doing?",
        "ob_friends": "Who are your best friends?",
        "ob_setting": "Where do you live?",
        "ob_buddy": "Pick your reading buddy!",
        "ob_goal": "How long will you read each day?",
        "ob_done": "All set! Now let's see which letters you know.",
        "who_reading": "Who's reading today?",
        "which_story": "Which story today?",
        "listen_tap": "Listen, then tap that letter.",
        "bigger_stories": "Bigger stories now!",
        "new_letters": "New letters you can read!",
        "practise_these": "Let's practise these:",
        "limit_read": "That's all for today. Let's read again tomorrow!",
        "limit_play": "That's all for today. Let's play again tomorrow!",
        "maths_well_done": "Well done!",
        "maths_bigger": "Bigger numbers next!",
        "maths_am_i_right": "Am I right?",
        "maths_cat_right": "Yes! I was right. Thank you!",
        "maths_cat_wrong": "Oh, I made a mistake! Now you show me.",
        "maths_count_see": "Let's count together and see.",
        "teach_hello": "I'll read this story. Can you catch my mistakes?",
        "teach_not_this": "I think I read that one right. Listen again!",
        "teach_done": "You're a great teacher!",
        "teach_tap": "Tap the words I read wrong!",
        "today_go": "Today's reading!",
        "warm_up": "Warm up! Tap a sound to hear it.",
        "done_today": "Great reading today!",
        "quest_locked": "Finish this one first!",
        "stop_up": "You reached a new stop on your path!",
        "play_title": "What shall we play?",
        "q_title": "What happened in the story?",
        "look_back": "Let's look back together.",
        "listen_first": "Let's listen to the story together first.",
    },
}

NE_DIGITS = "०१२३४५६७८९"


def level_up(lang: str, n: int) -> str:
    """'You reached Level 5!' (LevelUpCard). n is 1-10, so the set of lines stays fixed."""
    return f"तह {_num(lang, n)} पुग्यौ!" if lang == "ne" else f"You reached Level {n}!"


def _num(lang: str, n: int) -> str:
    return "".join(NE_DIGITS[int(d)] for d in str(n)) if lang == "ne" else str(n)


def my_answer(lang: str, n: int) -> str:
    """The buddy answers a maths problem first (MathsScreen): 'My answer: 7. Am I right?'"""
    return f"मेरो उत्तर: {_num(lang, n)}। ठीक हो?" if lang == "ne" else f"My answer: {n}. Am I right?"


# Lines with a number: key -> (lowest n, highest n, line). A fixed, small set.
# my_answer: numbers up to 20, and the buddy's mistakes (teach.cat_answer) reach a+b = 40.
NUMBERED = {"level_up": (1, 10, lambda lang, n: level_up(lang, n)), "my_answer": (0, 40, my_answer)}


def for_learner(lang: str, key: str, name: str, buddy: str) -> str | None:
    """Lines with the child's own name or reading buddy, filled from their
    profile (never from the request). None for an unknown key."""
    lines = {
        "ne": {
            "greet": f"नमस्ते {name}! पढ्न तयार हुनुहुन्छ?",
            "teach_first": f"पहिले एउटा कथा पढ्नुस्, अनि {buddy}लाई सिकाउन आउनुस्।",
        },
        "en": {
            "greet": f"Hi {name}! Ready to read?",
            "teach_first": f"Read a story first, then come and teach the {buddy}.",
        },
    }
    return lines.get(lang, {}).get(key)
