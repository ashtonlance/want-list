import { describe, expect, it } from "vitest";
import type { Catalog, CatalogCard } from "~/features/catalog/catalog";
import { rankVisual } from "../rank";
import { outline, type Frame } from "./outline";
import { nearest, parseFaces, searchFaces, signature } from "./visual";

function index(...features: Int8Array[]) {
  const buf = new ArrayBuffer(4 + 76 * features.length);
  const view = new DataView(buf);
  view.setUint32(0, 0x53434e31);
  features.forEach((v, i) => {
    const start = 4 + i * 76;
    view.setUint32(start, 100000 + i, true);
    for (let j = 0; j < 144; j += 2)
      view.setUint8(start + 4 + j / 2, 16 * ((v[j] ?? 0) + 8) + ((v[j + 1] ?? 0) + 8));
  });
  return parseFaces(buf);
}

function frame(light = 1, tilt = 0): Frame {
  const width = 200,
    height = 280;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = x - 20 - tilt * (y - 140),
        v = y - 28 + tilt * (x - 100);
      if (u < 0 || v < 0 || u >= 160 || v >= 224) continue;
      const band = u < 6 || v < 6 || u > 154 || v > 218;
      const c = band ? 200 : 90 + 60 * Math.sin(u / 14 + v / 21) + 25 * Math.sin(u / 2) * Math.cos(v / 2);
      data.set([c * light, (c + 30) * light, (210 - c / 2) * light, 255], (y * width + x) * 4);
    }
  return { data, width, height, guide: { x: 20, y: 28, w: 160, h: 224 } };
}

describe("on-device camera matching", () => {
  it("rejects wrong versions, empty and partial rows", () => {
    expect(() => parseFaces(new ArrayBuffer(80))).toThrow();
    for (const length of [0, 4, 79]) {
      const bytes = new ArrayBuffer(length);
      if (length >= 4) new DataView(bytes).setUint32(0, 0x53434e31);
      expect(() => parseFaces(bytes)).toThrow();
    }
  });
  it("keeps product ids and ties across packed signed features", () => {
    const feature = Int8Array.from({ length: 144 }, (_, i) => (i % 16) - 8);
    const faces = index(new Int8Array(144), feature, feature);
    expect(faces.vectors.slice(144, 288)).toEqual(feature);
    expect(nearest(faces, feature).map((h) => h.pid)).toEqual([100001, 100002]);
  });
  it("finds the artwork when tilted and dimmed, without the camera border", () => {
    const ref = signature(frame(), [
      [20, 28],
      [180, 28],
      [180, 252],
      [20, 252],
    ]);
    if (!ref) throw new Error("Missing reference");
    const tilted = frame(0.61, 0.105);
    const corners = outline(tilted);
    expect(corners?.[0][0]).toBeLessThan(14);
    const match = searchFaces(index(ref.slice().reverse(), ref), tilted);
    expect(match.hits[0]?.pid).toBe(100001);
    expect(match.hits[0]?.score).toBeGreaterThan(0.8);
  });
  it("doesn't identify a plain surface or a smooth shadow", () => {
    const image = frame();
    for (let i = 0; i < image.data.length; i++) image.data[i] = Math.floor(i / 1200);
    expect(searchFaces(index(new Int8Array(144)), image)).toEqual({ hits: [], empty: true });
  });
});

describe("offering printings", () => {
  const card = (pid: number, set: number, number: string): CatalogCard => ({
    pid,
    name: "Eevee",
    set,
    number,
    artist: -1,
    market: 0,
    rarity: 0,
  });
  const cards = [card(1, 0, "20"), card(2, 1, "10"), card(3, 1, "10"), card(4, 1, "11")];
  const cat: Catalog = {
    cards,
    byPid: new Map(cards.map((c) => [c.pid, c])),
    sets: [
      { name: "English", jp: false, date: "" },
      { name: "Japanese", jp: true, date: "" },
    ],
    artists: [],
    rarities: [],
    asOf: "",
    upcoming: [],
  };
  const rank = (...pairs: number[][]) =>
    rankVisual(cat, { empty: false, hits: pairs.map(([pid = 0, score = 0]) => ({ pid, score })) });
  it("asks for a choice between languages and includes a finish without its own scan", () => {
    const match = rank([2, 0.99], [1, 0.98]);
    expect(match?.conf).toBe("medium");
    expect(match?.alts.map((c) => c.pid)).toEqual([2, 1, 3]);
    expect(rank([2, 0.99])?.conf).toBe("medium");
  });
  it("skips stale IDs, requires separation and leaves weak matches to text", () => {
    expect(rank([99, 1], [1, 0.98], [2, 0.76])?.conf).toBe("high");
    expect(rank([1, 0.91])?.conf).toBe("medium");
    expect(rank([1, 0.98], [4, 0.9])?.conf).toBe("medium");
    expect(rank([1, 0.6])).toBeNull();
    expect(rank([99, 1])).toBeNull();
  });
});
