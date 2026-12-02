"""Nepali clips are listened to before they are kept (user 2026-12-02: a Bengali voice for Nepali)."""

from athena import tts


def test_wrong_voice_rule():
    assert tts.wrong_voice("नयाँ अक्षर! पढ्न सक्छौ।", "bengali")
    assert tts.wrong_voice("मेरो उत्तर: २२। ठीक हो?", "english")
    assert not tts.wrong_voice("आज राम्रो पढ्यौ!", "hindi")  # too close to tell in a short line
    assert not tts.wrong_voice("उ", "english")  # one sound: too short to judge
    assert tts.wrong_voice("उ", "bengali")


def test_a_bengali_clip_is_remade_and_one_never_right_is_not_kept(monkeypatch, tmp_path):
    monkeypatch.setattr(tts, "CACHE", tmp_path)
    monkeypatch.setattr(tts.media, "put_blob", lambda *a, **k: None)
    made, heard = [], iter(["bengali", "nepali"])
    monkeypatch.setattr(tts, "_synth", lambda lang, word: made.append(word) or f"clip{len(made)}".encode())
    monkeypatch.setattr(tts, "heard_language", lambda wav: next(heard))
    assert tts.make("ne", "नयाँ अक्षर! पढ्न सक्छौ।") == b"clip2"  # the second try, in Nepali
    assert len(list(tmp_path.glob("*.wav"))) == 1

    monkeypatch.setattr(tts, "heard_language", lambda wav: "bengali")
    made.clear()
    tts.make("ne", "सधैँ बङ्गाली")
    assert len(made) == tts.NE_TRIES and len(list(tmp_path.glob("*.wav"))) == 1  # not kept


def test_english_is_not_listened_to(monkeypatch, tmp_path):
    monkeypatch.setattr(tts, "CACHE", tmp_path)
    monkeypatch.setattr(tts.media, "put_blob", lambda *a, **k: None)
    monkeypatch.setattr(tts, "_synth", lambda lang, word: b"clip")
    monkeypatch.setattr(tts, "heard_language", lambda wav: (_ for _ in ()).throw(AssertionError("no check for English")))
    assert tts.make("en", "Sam sat.") == b"clip"
