"""Offline Gem Pack vectors in the app's existing art.bin space.

python tools/gem-art.py LOCAL_IMAGE_DIRECTORY LOCAL_VISION_MODEL.onnx
Use the fp32 Xenova/clip-vit-base-patch32 vision_model.onnx used by embed.mjs.
Requires numpy, Pillow and onnxruntime. Reads only known checklist images.
"""
import json
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps


def pixels(path):
    with Image.open(path) as img:
        crop = ImageOps.fit(img.convert('RGB'), (224, 224), Image.Resampling.BICUBIC)
    rgb = np.asarray(crop, dtype=np.float32) / 255
    normalized = (rgb - [.48145466, .4578275, .40821073]) / [.26862954, .26130258, .27577711]
    return normalized.transpose(2, 0, 1).astype(np.float32)


def unit(x):
    return x / np.maximum(np.linalg.norm(x, axis=1, keepdims=True), 1e-9)


def main(folder, model):
    base = Path("src/features/explore")
    raw = Path('tools/art/pca.bin').read_bytes()
    assert raw[:8] == b'PCA1\x30\x00\x00\x02'
    mean, *axes = np.frombuffer(raw, '<f4', offset=8).reshape(49, 512)
    opt = ort.SessionOptions()
    opt.intra_op_num_threads = 2
    encoder = ort.InferenceSession(model, opt, providers=['CPUExecutionProvider'])
    rows = json.loads((base / "gems/printings.json").read_text())
    vectors = {}
    for start in range(0, len(rows), 12):
        batch = rows[start:start + 12]
        images = np.stack([pixels(folder / row[-1].split('?')[0]) for row in batch])
        features, = encoder.run(['image_embeds'], {'pixel_values': images})
        projected = unit((unit(features) - mean) @ np.array(axes).T)
        for (v, num, *_), vector in zip(batch, projected):
            key = f"gem:CBB{v}C-{num[:5].replace(' ', '')}"
            vectors[key] = np.rint(vector * 127).astype(int).tolist()
        if start % 120 == 0:
            print(len(vectors), flush=True)
    assert len(vectors) == len(rows)
    (base / "recs/gemArt.json").write_text("{\n" + ",\n".join(
        f'  "{key}": {row}' for key, row in vectors.items()) + "\n}\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]), sys.argv[2])
