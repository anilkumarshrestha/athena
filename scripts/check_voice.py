"""Listen to the shipped Nepali clips and list any that are not in a Nepali voice.

  .venv/bin/python scripts/check_voice.py           # report only
  .venv/bin/python scripts/check_voice.py --remake  # remake the wrong ones (checked as they are made)

The fixed lines (letters, praise, child phrases) are synthesised once and shipped in
media/sounds (scripts/warm_sounds.py), so one made in the wrong voice is heard by every child.
The TTS model, asked for Nepali, sometimes answers in a Bengali voice (user, 2026-12-02).
"""

import argparse
import hashlib
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from athena import tts  # noqa: E402
from athena.api import PHRASES, PRAISE  # noqa: E402
from athena.diagnostic import _NE_T1, _NE_T2  # noqa: E402
from athena.phrases import NUMBERED  # noqa: E402


def nepali_lines() -> list[str]:
    lines = [tts.letter_phrase("ne", x) for x in _NE_T1 + _NE_T2]
    lines += list(PRAISE["ne"].values()) + list(PHRASES["ne"].values())
    lines += [line("ne", n) for lo, hi, line in NUMBERED.values() for n in range(lo, hi + 1)]
    return list(dict.fromkeys(lines))


def key(text: str) -> str:
    return hashlib.sha256(f"v2:ne:{text}".encode()).hexdigest()[:24]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--remake", action="store_true")
    args = ap.parse_args()
    clips = [(t, f) for t in nepali_lines() if (f := tts.SHIPPED / f"{key(t)}.wav").exists()]

    def hear(item):
        text, f = item
        try:
            return text, f, tts.heard_language(f.read_bytes())
        except Exception as e:  # noqa: BLE001
            return text, f, f"error {type(e).__name__}"

    with ThreadPoolExecutor(6) as pool:
        heard = list(pool.map(hear, clips))
    counts: dict[str, int] = {}
    for _, _, lang in heard:
        counts[lang] = counts.get(lang, 0) + 1
    print(f"{len(heard)} shipped Nepali clips:", counts)
    wrong = [(t, f, lang) for t, f, lang in heard if not lang.startswith("error") and tts.wrong_voice(t, lang)]
    for t, f, lang in wrong:
        print(f"  {lang}: {t}  ({f.name})")
    if args.remake:
        for t, f, _ in wrong:
            (tts.CACHE / f.name).unlink(missing_ok=True)
            data = tts.make("ne", t)  # fresh, listened to; kept (cache + cloud copy) only if right
            if (tts.CACHE / f.name).exists():
                f.write_bytes(data)
                print(f"  remade: {t}")
            else:
                print(f"  still not Nepali after {tts.NE_TRIES} tries, left out: {t}")


if __name__ == "__main__":
    main()
