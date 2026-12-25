"""Rebuild the optional camera index from a local cache of public catalog thumbnails.

Python 3 + Pillow. Run from the repo root:
    python tools/scan-index.py PATH_TO_THUMBNAILS
Use the same TCGplayer 200w JPEGs as the scanner, named <product id>.jpg.
No camera photos, substituted base art, user data, or network access. The app
can still look up newer, unindexed cards via OCR or the ordinary catalog search.
"""
import json
from pathlib import Path
import struct
import sys

from PIL import Image


def fingerprint(path):
    with Image.open(path) as image:
        if not 0.65 < image.width / image.height < 0.8:
            return None
        w, h = image.size
        grid = image.convert("RGB").resize(
            (8, 12), Image.Resampling.BOX, box=(w * .05, h * .04, w * .95, h * .96)
        )
    pixels = [grid.getpixel((x, y)) for y in range(12) for x in range(8)]
    # Match the inner-face sampling and signed nibbles in engine/visual.ts.
    light = [(r + 2 * g + b) / 4 for r, g, b in pixels]
    mean = sum(light) / 96
    std = (sum((v - mean) ** 2 for v in light) / 96) ** .5
    if std < 4:
        return None
    values = [(v - mean) * 3 / max(std, 10) for v in light]
    for y in range(0, 12, 2):
        for x in range(0, 8, 2):
            start = 8 * y + x
            for ch in (0, 2):
                values.append(1.75 * sum(
                    (pixels[i][ch] - pixels[i][1]) / (light[i] + 50)
                    for i in (start, start + 1, start + 8, start + 9)
                ))
    packed = [int(max(0, min(15, v + 8.5))) for v in values]
    return bytes(16 * packed[i] + packed[i + 1] for i in range(0, 144, 2))


def main(directory):
    catalog = json.loads(Path("catalog.json").read_text())
    ids = sorted({row[0] for row in catalog["cards"]})
    output = Path("src/features/scan/engine/faces.bin")
    data = bytearray(b"SCN1")
    for pid in ids:
        path = directory / f"{pid}.jpg"
        if path.is_file():
            features = fingerprint(path)
            if features:
                data.extend(struct.pack("<I", pid))
                data.extend(features)
    count = (len(data) - 4) // 76
    print(f"{count} of {len(ids)} products indexed")
    if count < len(ids) * .85:
        raise SystemExit("Incomplete thumbnail directory, preserving existing index")
    output.write_bytes(data)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
