import type { ArtIndex } from "./art";
import { rowOf } from "./art";
import { basePid, printings } from "./illustrations";
import gemVectors from "./gemArt.json";

const cn: Readonly<Record<string, readonly number[]>> = gemVectors;
export type Vector = Int8Array | readonly number[];
function direct(index: ArtIndex, id: string): Vector | undefined {
  if (id.startsWith("gem:")) {
    const v = cn[id];
    return v?.length === index.dims ? v : undefined;
  }
  if (!/^cat:\d+$/.test(id)) return;
  const pid = Number(id.slice(4));
  let r = rowOf(index, pid);
  if (r < 0 && basePid(pid) !== pid) r = rowOf(index, basePid(pid));
  if (r < 0) return;
  return index.vectors.subarray(r * index.dims, (r + 1) * index.dims);
}
// Prefer the exact scan. A known alternate is visual evidence only.
export function vectorFor(index: ArtIndex, id: string) {
  const own = direct(index, id);
  if (own) return own;
  for (const other of printings(id)) {
    if (other === id) continue;
    const vector = direct(index, other);
    if (vector) return vector;
  }
}
export function likeness(a: Vector, b: Vector) {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += (a[i] ?? 0) * (b[i] ?? 0);
  return dot / (127 * 127);
}
