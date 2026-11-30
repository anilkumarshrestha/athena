"""Keep the on-disk caches (spoken audio, word timings, glosses, names) under a size budget.

On Cloud Run the disk is memory: an instance that lives for days (MIN_INSTANCES=1) would
otherwise fill its 2 GiB with cached audio and be killed. Everything trimmed here can be made
again, and with MEDIA_BUCKET set most of it comes back from the bucket instead of a model.
Shipped files (media/sounds, the pre-drawn media/pictures) are never in these folders.
"""

import logging
from pathlib import Path

log = logging.getLogger("athena")


def trim(dirs: list[Path], max_bytes: int) -> int:
    """Delete the oldest files (by write time) across `dirs` until they fit. Returns bytes freed."""
    files, seen = [], set()
    for d in dirs:  # a folder may sit inside another (tts/timings): each file once
        if d.is_dir():
            for p in d.rglob("*"):
                try:
                    if p.is_file() and (key := p.resolve()) not in seen:
                        seen.add(key)
                        st = p.stat()
                        files.append((st.st_mtime, st.st_size, p))
                except OSError:
                    continue  # removed meanwhile
    total = sum(size for _, size, _ in files)
    freed = 0
    for _, size, p in sorted(files):
        if total - freed <= max_bytes:
            break
        try:
            p.unlink()
            freed += size
        except OSError:
            continue
    if freed:
        log.info("disk cache trimmed: %.1f MB freed, %.1f MB kept", freed / 1e6, (total - freed) / 1e6)
    return freed
