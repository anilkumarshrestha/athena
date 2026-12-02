"""Join Pip's animation frames into one strip image per animation (DESIGN.md §6.27).

  .venv/bin/python scripts/make_pip_sprites.py

Reads the artist's frames, frontend/public/pip/<Animation>/<Name>-<n>.png (240x240, transparent),
and writes frontend/public/pip/sprites/<key>.webp: the frames side by side in order, so the app
loads one image per animation and steps through it (components/RedPanda.tsx). Every frame is cut
to the same square: the smallest one around Pip in all frames of all animations, so Pip fills the
box (the frames have wide empty margins) and stays lined up within and across animations. Re-run after
replacing or adding frames. Prints each strip's key, frame count and size for RedPanda.tsx.
"""

import re
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "frontend" / "public" / "pip"
OUT = SRC / "sprites"


def key(folder: str) -> str:
    """'Wait 1' -> 'wait1', 'Sidelook' -> 'sidelook'"""
    return re.sub(r"[^a-z0-9]", "", folder.lower())


def square_crop(folders: list[Path]) -> tuple[int, int, int, int]:
    """The smallest square (plus a little room) holding Pip in every frame."""
    boxes = [Image.open(f).getbbox() for d in folders for f in d.glob("*.png")]
    x0, y0 = min(b[0] for b in boxes), min(b[1] for b in boxes)
    x1, y1 = max(b[2] for b in boxes), max(b[3] for b in boxes)
    w, h = Image.open(next(folders[0].glob("*.png"))).size
    side = min(max(x1 - x0, y1 - y0) + 6, w, h)
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    left = max(0, min(w - side, cx - side // 2))
    top = max(0, min(h - side, cy - side // 2))
    return left, top, left + side, top + side


def main() -> None:
    OUT.mkdir(exist_ok=True)
    folders = sorted(p for p in SRC.iterdir() if p.is_dir() and p != OUT)
    crop = square_crop(folders)
    print("crop", crop)
    for folder in folders:
        frames = sorted(folder.glob("*.png"), key=lambda p: int(re.findall(r"(\d+)\.png$", p.name)[0]))
        if not frames:
            continue
        imgs = [Image.open(f).convert("RGBA").crop(crop) for f in frames]
        w, h = imgs[0].size
        if any(i.size != (w, h) for i in imgs):
            sys.exit(f"{folder.name}: frames differ in size")
        strip = Image.new("RGBA", (w * len(imgs), h), (0, 0, 0, 0))
        for n, im in enumerate(imgs):
            strip.paste(im, (n * w, 0))
        path = OUT / f"{key(folder.name)}.webp"
        strip.save(path, "WEBP", quality=90, method=6)
        print(f"{key(folder.name)}: {len(imgs)} frames, {w}x{h}, {path.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
