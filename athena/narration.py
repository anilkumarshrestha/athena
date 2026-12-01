""""Read to me": a story read aloud sentence by sentence, with a start/end time per word so
the page can light each word as it is spoken (karaoke).

Audio: Gemini TTS per sentence (natural prosody; cached like word audio).
Timings: speech-to-text with word time offsets run over our own TTS audio (once, cached),
matched to the story's words. If that fails, timings are estimated from word length.
"""

import hashlib
import io
import json
import logging
import wave
from pathlib import Path

from athena.assess.align import fold, tokens
from athena import media
from athena.tts import CACHE as TTS_CACHE
from athena.tts import speak_word

log = logging.getLogger("athena")
TIMING_CACHE = TTS_CACHE.parent / "timings"
LANG_CODE = {"ne": "ne-NP", "en": "en-US"}


def _pcm(wav_bytes: bytes) -> tuple[bytes, int, float]:
    with wave.open(io.BytesIO(wav_bytes)) as w:
        rate = w.getframerate()
        frames = w.readframes(w.getnframes())
    return frames, rate, len(frames) / 2 / rate


def _estimate(words: list[str], duration: float) -> list[tuple[float, float]]:
    """Fallback: share the sentence time by word length (small lead-in and tail)."""
    lead, tail = 0.15, 0.25
    weights = [max(1, len(w)) + 1 for w in words]  # +1: the gap after each word
    span = max(0.1, duration - lead - tail)
    out, t = [], lead
    for w in weights:
        d = span * w / sum(weights)
        out.append((round(t, 2), round(t + d * 0.85, 2)))
        t += d
    return out


def _stt_offsets(language: str, pcm: bytes, rate: int, phrases: list[str]) -> list[tuple[str, float, float]]:
    from google.api_core.client_options import ClientOptions
    from google.cloud import speech_v1 as sp

    from athena.config import settings

    client = sp.SpeechClient(client_options=ClientOptions(quota_project_id=settings().google_cloud_project or None))
    r = client.recognize(
        config=sp.RecognitionConfig(
            encoding=sp.RecognitionConfig.AudioEncoding.LINEAR16,
            sample_rate_hertz=rate,
            language_code=LANG_CODE[language],
            enable_word_time_offsets=True,
            speech_contexts=[sp.SpeechContext(phrases=phrases, boost=15)],
        ),
        audio=sp.RecognitionAudio(content=pcm),
        timeout=20,
    )
    return [
        (w.word, w.start_time.total_seconds(), w.end_time.total_seconds())
        for res in r.results
        for w in res.alternatives[0].words
    ]


def _timings(language: str, sentence: str, wav: bytes) -> list[tuple[float, float]]:
    words = tokens(language, sentence)
    pcm, rate, duration = _pcm(wav)
    try:
        heard = _stt_offsets(language, pcm, rate, sorted(set(words)))
    except Exception:  # noqa: BLE001
        log.warning("narration timing STT failed; estimating")
        return _estimate(words, duration)
    # Greedy in-order match of heard words to the sentence's words (pronunciation fold).
    out: list[tuple[float, float] | None] = [None] * len(words)
    j = 0
    for w, start, end in heard:
        hw = fold(language, tokens(language, w)[0]) if tokens(language, w) else ""
        for k in range(j, min(j + 3, len(words))):
            if fold(language, words[k]) == hw:
                out[k] = (round(start, 2), round(end, 2))
                j = k + 1
                break
    if sum(x is not None for x in out) < max(1, len(words) // 2):
        return _estimate(words, duration)
    # Fill gaps (unmatched words) between known neighbours.
    est = _estimate(words, duration)
    return [x if x is not None else est[i] for i, x in enumerate(out)]


INTRO = {"en": "The story is about: {title}.", "ne": "कथाको नाम: {title}।"}


def intro(language: str, title: str) -> str:
    """The line spoken before the story: what it is about (its title)."""
    return INTRO.get(language, INTRO["en"]).format(title=title.strip().rstrip(".।!?"))


def _intro_part(language: str, title: str) -> dict:
    line = intro(language, title)
    speak_word(language, line)  # cached under the same key as audio_key
    return {"text": line, "audio_key": hashlib.sha256(f"v2:{language}:{line}".encode()).hexdigest()[:24], "words": []}


def _sentence_part(language: str, sentence: str, base: int) -> dict:
    """One sentence read aloud, with its word timings (indices from `base`, over the whole story)."""
    wav = speak_word(language, sentence)  # cached per text, language-coded
    key = hashlib.sha256(f"v2:{language}:{sentence}".encode()).hexdigest()[:24]
    tpath = TIMING_CACHE / f"{key}.json"
    if tpath.exists():
        timings = [tuple(x) for x in json.loads(tpath.read_text())]
    elif (shared := media.get_blob(f"tts/timings/{key}.json")) is not None:  # made on another instance
        timings = [tuple(x) for x in json.loads(shared)]
        TIMING_CACHE.mkdir(parents=True, exist_ok=True)
        tpath.write_bytes(shared)
    else:
        timings = _timings(language, sentence, wav)
        TIMING_CACHE.mkdir(parents=True, exist_ok=True)
        tpath.write_text(json.dumps(timings))
        media.put_blob(f"tts/timings/{key}.json", json.dumps(timings).encode(), "application/json")
    n = len(tokens(language, sentence))
    return {"text": sentence, "audio_key": key,
            "words": [{"index": base + i, "start": s, "end": e} for i, (s, e) in enumerate(timings[:n])]}


def part_count(sentences: list[str], title: str | None = None) -> int:
    return len(sentences) + (1 if title and title.strip() else 0)


def narrate_part(language: str, sentences: list[str], title: str | None, i: int) -> dict:
    """Part i of the story read aloud (0: what it is about, when there is a title). One part at a
    time, so reading can start as soon as the first one is ready (2026-11-29: a long story built
    every sentence, one after another, before a word was read)."""
    has_intro = bool(title and title.strip())
    if has_intro and i == 0:
        return _intro_part(language, title or "")
    k = i - 1 if has_intro else i
    if not 0 <= k < len(sentences):
        raise IndexError(i)
    base = sum(len(tokens(language, s)) for s in sentences[:k])
    return _sentence_part(language, sentences[k], base)


def narrate(language: str, sentences: list[str], title: str | None = None, workers: int = 4) -> list[dict]:
    """[{text, audio_key, words: [{index, start, end}]}], word indices over the whole story.
    With a title, a first part says what the story is about (no words: nothing to light).
    Parts are built in parallel; an intro that fails is left out, the story is still read."""
    from concurrent.futures import ThreadPoolExecutor

    n = part_count(sentences, title)
    with ThreadPoolExecutor(max_workers=max(1, min(workers, n))) as pool:
        futures = [pool.submit(narrate_part, language, sentences, title, i) for i in range(n)]
    out = []
    for i, f in enumerate(futures):
        try:
            out.append(f.result())
        except Exception:
            if i == 0 and title and title.strip():
                log.warning("narration intro failed")
                continue
            raise
    return out


def audio_path(key: str) -> Path | None:
    """The sentence audio "read to me" plays: built here, or on another instance (bucket)."""
    p = TTS_CACHE / f"{key}.wav"
    if p.exists():
        return p
    if (data := media.get_blob(f"tts/{key}.wav")) is not None:
        TTS_CACHE.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
        return p
    return None
