"""Text-to-speech for single story words (re-teach: "hear it").

Gemini TTS: Cloud Text-to-Speech has no Nepali voice. The text sent is the bare word;
an instruction in the prompt gets read aloud (seen in the STT probe). Output is raw
24 kHz 16-bit mono PCM, wrapped as WAV. Cached on disk by language + word, so each
word is synthesised once.
"""

import hashlib
import io
import logging
import wave
from pathlib import Path
from typing import Literal

from google.genai import types
from pydantic import BaseModel

from athena import media
from athena.config import genai_client, settings
from athena.retry import with_retry

log = logging.getLogger(__name__)

TTS_MODEL = "gemini-3.8-flash-tts"
# Telling the model the language fixes guessed pronunciations (ह read as "he").
LANG_CODE = {"ne": "ne-NP", "en": "en-US"}
CACHE = Path(__file__).resolve().parent.parent / "media" / "tts"
# Fixed phrases (letter-game letters, praise) synthesised ahead by scripts/warm_sounds.py and
# shipped in the image: instant even on a fresh Cloud Run instance with an empty CACHE.
SHIPPED = Path(__file__).resolve().parent.parent / "media" / "sounds"


def _wav(pcm: bytes, rate: int = 24000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm)
    return buf.getvalue()


class _Heard(BaseModel):
    language: Literal["nepali", "hindi", "bengali", "english", "other"]


def heard_language(wav: bytes) -> str:
    """Which language a clip sounds like (Flash-Lite listening). The TTS model, asked for ne-NP,
    now and then speaks Devanagari with a Bengali voice (user, 2026-12-02)."""
    r = with_retry(
        lambda: genai_client("judge").models.generate_content(
            model=settings().safety_model,
            contents=[
                types.Part.from_bytes(data=wav, mime_type="audio/wav"),
                "Which language is this voice speaking? Judge by the accent and pronunciation, not "
                "the words alone. Answer nepali, hindi, bengali, english or other.",
            ],
            config=types.GenerateContentConfig(
                response_mime_type="application/json", response_schema=_Heard, temperature=0,
                max_output_tokens=50, thinking_config=types.ThinkingConfig(thinking_level="minimal"),
            ),
        ),
        "tts-check",
    )
    return (r.parsed if isinstance(r.parsed, _Heard) else _Heard.model_validate_json(r.text or "")).language


# Nepali and Hindi share a script and, in a word or two, much of their sound: telling them apart
# from one short clip is unreliable, so only a clearly other voice is refused. A lone word or
# letter (उ, ए) is too short to judge at all (heard as "english"/"other" when it is fine), so it is
# refused only as Bengali. Checked on the 132 shipped clips, 2026-12-02: 2 Bengali sentences.
NE_OK = {"nepali", "hindi"}
NE_TRIES = 3


def wrong_voice(text: str, heard: str) -> bool:
    if len(text.split()) < 2:
        return heard == "bengali"
    return heard not in NE_OK


def _synth(language: str, word: str) -> bytes:
    r = with_retry(
        lambda: genai_client().models.generate_content(
            model=TTS_MODEL,
            contents=word,
            config=types.GenerateContentConfig(
                response_modalities=["AUDIO"],
                speech_config=types.SpeechConfig(language_code=LANG_CODE.get(language, "en-US")),
            ),
        ),
        "tts",
    )
    part = r.candidates[0].content.parts[0].inline_data
    data = part.data
    if not data.startswith(b"RIFF"):
        mime = part.mime_type or ""
        rate = int(mime.split("rate=")[-1]) if "rate=" in mime else 24000
        data = _wav(data, rate)
    return data


def speak_word(language: str, word: str) -> bytes:
    key = hashlib.sha256(f"v2:{language}:{word}".encode()).hexdigest()[:24]  # v2: with language code
    path = CACHE / f"{key}.wav"
    if path.exists():
        return path.read_bytes()
    if (shipped := SHIPPED / f"{key}.wav").exists():
        return shipped.read_bytes()
    if (data := media.get_blob(f"tts/{key}.wav")) is not None:  # made on another instance
        CACHE.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return data
    return make(language, word, key)


def make(language: str, word: str, key: str | None = None) -> bytes:
    """Synthesise afresh (no cache lookup), listen if Nepali, keep it if right. Also how a clip
    found in the wrong voice is remade (scripts/check_voice.py)."""
    key = key or hashlib.sha256(f"v2:{language}:{word}".encode()).hexdigest()[:24]
    path = CACHE / f"{key}.wav"
    # Nepali: listened to before it is kept. Every clip is cached for good and shared by every
    # child, so one in the wrong voice would be heard again and again. Remade until it sounds
    # right; one that never does is played this once but not kept (the next ask tries again).
    data = _synth(language, word)
    for attempt in range(NE_TRIES if language == "ne" else 0):
        try:
            heard = heard_language(data)
        except Exception:  # noqa: BLE001 - no check available: keep it, as before the check
            break
        if not wrong_voice(word, heard):
            break
        log.warning("tts: %r came out %s (try %d)", word, heard, attempt + 1)
        if attempt + 1 == NE_TRIES:
            return data  # never cached
        data = _synth(language, word)
    CACHE.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    media.put_blob(f"tts/{key}.wav", data, "audio/wav")  # before returning: the next request may land elsewhere
    return data


def letter_phrase(language: str, letter: str) -> str:
    """How a teacher says a letter so it cannot be misheard.
    Nepali: "ह, हातको ह" (the letter anchored in a familiar word, as in class: "क, कमलको क").
    English: "a for apple", as English letters are taught in Nepali classrooms: the letter's
    name, then a word that starts with its sound. (A true phonics sound needs recorded audio:
    a TTS reads a lone "a" as its name, and the TTS model accepts no system instruction.)
    Two-letter sounds that never start a word: "ck, as in duck"."""
    anchor = anchor_word(language, letter)
    if not anchor or anchor == letter:
        return letter
    if language == "ne":
        return f"{letter}, {anchor}को {letter}"
    return f"{letter} for {anchor}" if anchor.startswith(letter) else f"{letter}, as in {anchor}"


def unit_phrase(language: str, unit: str) -> str:
    """What a letter tile says when tapped (letter cards, the story wait warm-up).
    Letters and conjuncts as a teacher says them: "d for dog", "क, कमलको क", "क्ष, क्षेत्रको क्ष".
    A vowel sign cannot be said alone, so it is the word that shows it; a tricky word is itself.
    A bare Devanagari word alone tends to be read with a Hindi accent; the Nepali "को" phrase
    keeps the voice Nepali."""
    from athena.letters import example_word

    kind, _, glyph = unit.partition(":")
    if kind in ("c", "g"):
        return letter_phrase(language, glyph)
    word = example_word(language, unit) or glyph
    if kind == "k" and language == "ne" and word == glyph:  # न्छ starts no word: one that has it
        from athena.letters import _ne_examples

        word = next((w for w, sigs in _ne_examples() if unit in sigs), glyph)
    if kind == "k" and language == "ne" and word != glyph:
        return f"{glyph}, {word}को {glyph}"
    return word


def anchor_word(language: str, letter: str) -> str | None:
    """The one familiar word a letter is tied to: spoken in letter_phrase AND shown (with its
    picture) on the help card, so what the child hears and sees always match."""
    from athena.letters import example_word

    if language == "en" and letter in EN_ANCHORS:
        return EN_ANCHORS[letter]  # starts with the letter's short sound (apple, not bag, for a)
    return example_word(language, ("c:" if language == "ne" else "g:") + letter)


EN_ANCHORS = {
    "s": "sun", "a": "apple", "t": "tent", "p": "pig", "i": "insect", "n": "net",
    "m": "map", "d": "dog", "g": "goat", "o": "octopus", "c": "cat", "k": "kite",
    "e": "egg", "u": "umbrella", "r": "rain", "h": "hat", "b": "bed", "f": "fish", "l": "leg",
}
