import { cardOutline, type Rect } from "../single";
import type { Point, Quad } from "./image";

export interface Frame {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  guide: Rect;
}

interface Line {
  offset: number;
  slope: number;
}

// Search for a long, straight contrast step near each side of the guide. Vote across the middle
// of the side (away from fingers and rounded corners). A glare spot can only cast a few votes.
// Both axes are relative to the centre of the guide, in pixels.
function edge(frame: Frame, vertical: boolean, sign: number): Line | null {
  const { width, height, data, guide: g } = frame;
  const cx = g.x + g.w / 2;
  const cy = g.y + g.h / 2;
  const span = vertical ? g.h : g.w;
  const radius = (vertical ? g.w : g.h) / 2;
  const step = vertical ? 4 : width * 4;
  const limit = vertical ? width : height;
  const origin = vertical ? cx : cy;
  const mid = vertical ? cy : cx;
  let best = 0;
  let line = null;
  for (let r = Math.round(radius * 1.16); r >= radius * 0.55; r--) {
    const offset = sign * r;
    for (let k = -12; k <= 12; k++) {
      const slope = k * 0.02;
      let votes = 0;
      for (let n = -18; n <= 18; n++) {
        const u = (n * span) / 56;
        const v = Math.round(origin + offset + slope * u);
        if (v < 2 || v >= limit - 2) continue;
        const t = Math.round(mid + u);
        const i = (vertical ? t * width + v : v * width + t) * 4;
        let contrast = 0;
        for (let ch = i; ch < i + 3; ch++)
          contrast += Math.abs((data[ch - step] ?? 0) - (data[ch + step] ?? 0));
        votes += Math.min(1, contrast / 150);
      }
      // Prefer the outside edge to the printed border a few pixels inside it.
      const score = votes * (0.65 + (0.35 * r) / radius);
      if (score > best) {
        best = score;
        line = { offset, slope };
      }
    }
  }
  return best > 13 ? line : null;
}

export function outline(frame: Frame): Quad | null {
  const { x, y, w, h } = frame.guide;
  const left = edge(frame, true, -1);
  const right = edge(frame, true, 1);
  const top = edge(frame, false, -1);
  const bottom = edge(frame, false, 1);
  if (!left || !right || !top || !bottom) return null;
  if (Math.abs(left.slope - right.slope) > 0.26 || Math.abs(top.slope - bottom.slope) > 0.26) return null;
  const cross = (v: Line, u: Line): Point => {
    const dx = (v.offset + v.slope * u.offset) / (1 - u.slope * v.slope);
    return [x + w / 2 + dx, y + h / 2 + u.offset + u.slope * dx];
  };
  const corners: Quad = [cross(left, top), cross(right, top), cross(right, bottom), cross(left, bottom)];
  const relative = ([u, v]: Point): Point => [u / frame.width, v / frame.height];
  const [a, b, c, d] = corners;
  return cardOutline([relative(a), relative(b), relative(c), relative(d)], frame.width, frame.height, 0.27)
    ? corners
    : null;
}
