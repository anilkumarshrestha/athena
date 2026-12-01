"""Spoken audio and word timings shared through the media bucket: "read to me" built on one
Cloud Run instance plays from another (MAX_INSTANCES > 1)."""

import json

import pytest

from athena import media, narration, tts


@pytest.fixture
def bucket(monkeypatch, tmp_path):
    """A fake bucket, and this instance's local caches empty (a fresh instance)."""
    blobs: dict[str, bytes] = {}
    monkeypatch.setattr(media, "get_blob", lambda name: blobs.get(name))
    monkeypatch.setattr(media, "put_blob", lambda name, data, mime: blobs.__setitem__(name, data))
    monkeypatch.setattr(tts, "CACHE", tmp_path / "tts")
    monkeypatch.setattr(narration, "TTS_CACHE", tmp_path / "tts")
    monkeypatch.setattr(narration, "TIMING_CACHE", tmp_path / "tts" / "timings")
    return blobs


def test_audio_made_elsewhere_is_served_from_the_bucket(bucket):
    bucket["tts/" + "a" * 24 + ".wav"] = b"RIFF-from-instance-a"
    path = narration.audio_path("a" * 24)
    assert path is not None and path.read_bytes() == b"RIFF-from-instance-a"
    assert narration.audio_path("b" * 24) is None


def test_speak_word_uses_the_bucket_before_the_model(bucket, monkeypatch):
    import hashlib

    key = hashlib.sha256(b"v2:en:cat").hexdigest()[:24]
    bucket[f"tts/{key}.wav"] = b"RIFF-cat"
    monkeypatch.setattr(tts, "genai_client", lambda *a: pytest.fail("model called despite the bucket"))
    assert tts.speak_word("en", "cat") == b"RIFF-cat"
    assert (tts.CACHE / f"{key}.wav").read_bytes() == b"RIFF-cat"  # kept locally for next time


def test_new_audio_and_timings_are_shared(bucket, monkeypatch):
    class _Inline:
        data, mime_type = b"RIFF-new", "audio/wav"

    class _R:
        candidates = [type("C", (), {"content": type("X", (), {"parts": [type("P", (), {"inline_data": _Inline})]})})]

    monkeypatch.setattr(tts, "with_retry", lambda fn, name: _R)
    monkeypatch.setattr(narration, "speak_word", tts.speak_word)
    monkeypatch.setattr(narration, "_timings", lambda lang, sentence, wav: [(0.0, 0.4), (0.4, 0.9)])
    part = narration.narrate_part("en", ["The cat sat."], None, 0)
    assert bucket[f"tts/{part['audio_key']}.wav"] == b"RIFF-new"
    assert json.loads(bucket[f"tts/timings/{part['audio_key']}.json"]) == [[0.0, 0.4], [0.4, 0.9]]


def test_timings_made_elsewhere_are_not_recomputed(bucket, monkeypatch):
    import hashlib

    key = hashlib.sha256(b"v2:en:The cat sat.").hexdigest()[:24]
    bucket[f"tts/{key}.wav"] = b"RIFF-x"
    bucket[f"tts/timings/{key}.json"] = json.dumps([[0.0, 0.2], [0.2, 0.5], [0.5, 0.8]]).encode()
    monkeypatch.setattr(narration, "speak_word", tts.speak_word)
    monkeypatch.setattr(narration, "_timings", lambda *a: pytest.fail("timings recomputed despite the bucket"))
    part = narration.narrate_part("en", ["The cat sat."], None, 0)
    assert [w["start"] for w in part["words"]] == [0.0, 0.2, 0.5]
