import { project, squareToQuad, type Quad } from "./image";
import { outline, type Frame } from "./outline";

// SCN1: little-endian product id and 144 signed 4-bit features. See tools/scan-index.py.
// Unpack once in the worker, keeping each row contiguous for the hot dot-product loop.
const DIM = 144;
const STRIDE = 4 + DIM / 2;
export function parseFaces(buffer: ArrayBuffer) {
  const n = (buffer.byteLength - 4) / STRIDE;
  const view = new DataView(buffer);
  if (!Number.isInteger(n) || n < 1 || view.getUint32(0) !== 0x53434e31)
    throw new Error("Invalid scanner index");
  const pids = new Uint32Array(n);
  const vectors = new Int8Array(n * DIM);
  const scale = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const offset = 4 + i * STRIDE;
    pids[i] = view.getUint32(offset, true);
    let sum = 0;
    for (let j = 0; j < DIM; j += 2) {
      const byte = view.getUint8(offset + 4 + j / 2);
      const a = (byte >> 4) - 8;
      const b = (byte & 15) - 8;
      vectors[i * DIM + j] = a;
      vectors[i * DIM + j + 1] = b;
      sum += a * a + b * b;
    }
    scale[i] = sum ? 1 / Math.sqrt(sum) : 0;
  }
  return { pids, vectors, scale };
}

type Faces = ReturnType<typeof parseFaces>;
export interface Hit {
  pid: number;
  score: number;
}
export interface VisualRead {
  hits: Hit[];
  empty: boolean;
}

// Sample directly through the perspective map instead of rectifying half a million
// pixels on the UI thread. Ignore sleeve edges. Average 6×6 samples per grid cell.
export function signature(frame: Frame, corners: Quad): Int8Array | null {
  const { data, width, height } = frame;
  const map = squareToQuad(corners);
  // A plain tabletop or a soft shadow can correlate strongly with a card's
  // overall colour. Require detail along both axes inside the frame.
  let horizontal = 0,
    vertical = 0;
  for (let y = Math.floor(height * 0.25); y < height * 0.75; y += 3)
    for (let x = Math.floor(width * 0.25); x < width * 0.75; x += 3) {
      const i = (y * width + x) * 4 + 1;
      const g = data[i] ?? 0;
      if (Math.abs(g - (data[i + 12] ?? 0)) > 14) horizontal++;
      if (Math.abs(g - (data[i + 12 * width] ?? 0)) > 14) vertical++;
    }
  if (Math.min(horizontal, vertical) < (width * height) / 1600) return null;
  // White card stock and highlights supply a local white point. Use a
  // percentile so a few hot sensor pixels don't defeat a warm-light correction.
  const gain = (channel: number) => {
    const histogram = new Uint32Array(256);
    let count = 0;
    for (let y = Math.floor(height * 0.2); y < height * 0.8; y += 3)
      for (let x = Math.floor(width * 0.2); x < width * 0.8; x += 3) {
        const value = data[(y * width + x) * 4 + channel] ?? 0;
        histogram[value] = (histogram[value] ?? 0) + 1;
        count++;
      }
    let bright = 0;
    for (let i = 255; i >= 0; i--) {
      bright += histogram[i] ?? 0;
      if (bright >= count * 0.005) return Math.max(1, 240 / Math.max(i, 100));
    }
    return 1;
  };
  const red = gain(0),
    green = gain(1),
    blue = gain(2);
  const values = new Float32Array(DIM);
  let sum = 0;
  let sum2 = 0;
  for (let y = 0; y < 12; y++) {
    for (let x = 0; x < 8; x++) {
      let r = 0,
        g = 0,
        b = 0;
      for (let v = 0; v < 6; v++)
        for (let u = 0; u < 6; u++) {
          const [a, c] = project(
            map,
            0.05 + (0.9 * (6 * x + u + 0.5)) / 48,
            0.04 + (0.92 * (6 * y + v + 0.5)) / 72,
          );
          const i =
            (Math.min(height - 1, Math.max(0, Math.floor(c))) * width +
              Math.min(width - 1, Math.max(0, Math.floor(a)))) *
            4;
          r += data[i] ?? 0;
          g += data[i + 1] ?? 0;
          b += data[i + 2] ?? 0;
        }
      r *= red;
      g *= green;
      b *= blue;
      const l = (r + 2 * g + b) / 144;
      sum += l;
      sum2 += l * l;
      values[y * 8 + x] = l;
      const j = 96 + ((y >> 1) * 4 + (x >> 1)) * 2;
      // Chromaticity at half resolution. The offset dampens colour noise in shadows.
      const k = 1.75 / (36 * (l + 50));
      values[j] = (values[j] ?? 0) + (r - g) * k;
      values[j + 1] = (values[j + 1] ?? 0) + (b - g) * k;
    }
  }
  const mean = sum / 96;
  const sd = Math.sqrt(Math.max(0, sum2 / 96 - mean * mean));
  if (sd < 4) return null;
  for (let i = 0; i < 96; i++) values[i] = (((values[i] ?? 0) - mean) * 3) / Math.max(sd, 10);
  return Int8Array.from(values, (v) => Math.max(-8, Math.min(7, Math.round(v))));
}

export function nearest({ pids, vectors, scale }: Faces, query: Int8Array): Hit[] {
  const top: (Hit & { base: number })[] = [];
  const norm = Math.sqrt(query.reduce((s, x) => s + x * x, 0));
  if (!norm) return [];
  let floor = 0;
  for (let row = 0; row < pids.length; row++) {
    let dot = 0;
    const base = row * DIM;
    for (let j = 0; j < DIM; j++) dot += (vectors[base + j] ?? 0) * (query[j] ?? 0);
    const score = (dot * (scale[row] ?? 0)) / norm;
    if (score <= floor) continue;
    top.push({ pid: pids[row] ?? 0, score, base });
    top.sort((a, b) => b.score - a.score);
    if (top.length > 64) top.pop();
    if (top.length === 64) floor = top[63]?.score ?? 0;
  }
  // Re-rank the shortlist with a bounded error per feature. A bright stripe
  // across a sleeve shouldn't outweigh a match across the rest of the card.
  for (const hit of top) {
    let loss = 0;
    for (let j = 0; j < DIM; j++) {
      const delta = (vectors[hit.base + j] ?? 0) - (query[j] ?? 0);
      loss += Math.min(delta * delta, 16);
    }
    hit.score = 0.35 * hit.score + 0.65 * (1 - loss / (DIM * 14));
  }
  return top
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map(({ pid, score }) => ({ pid, score }));
}

export function searchFaces(faces: Faces, frame: Frame): VisualRead {
  const { x, y, w, h } = frame.guide;
  const guide: Quad = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  const found = outline(frame);
  const crops = found ? [found, guide] : [guide];
  let hits: Hit[] = [];
  let empty = true;
  for (const crop of crops) {
    const q = signature(frame, crop);
    if (!q) continue;
    empty = false;
    const result = nearest(faces, q);
    if ((result[0]?.score ?? 0) > (hits[0]?.score ?? 0)) hits = result;
    if ((hits[0]?.score ?? 0) > 0.87) break;
  }
  return { hits, empty };
}
