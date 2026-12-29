import { it, expect } from "vitest";
import { parseCatalog } from "~/features/catalog/catalog";
import { related } from "./similar";
import { printings } from "./illustrations";
it("finds a different species by image and never labels a metadata fallback as visual", () => {
  const cat = parseCatalog({
    artists: ["A", "B"],
    sets: [
      ["A", 0, "2000-02-01"],
      ["B", 1, "2025-01-01"],
    ],
    cards: [
      [1, "Pikachu", 0, "1", 0, 1, 0],
      [2, "Zubat", 1, "2", 0, 0, 1],
      [3, "Mew", 0, "3", 0, 3, 0],
    ],
  });
  const seed = { id: "cat:1", name: "Pikachu", illustrator: "A" };
  const art = { pids: Uint32Array.of(1, 2, 3), dims: 2, vectors: Int8Array.of(127, 0, 124, 2, 0, 127) };
  expect(related(cat, art, seed)[0]).toMatchObject({
    why: "Similar art",
    card: { pid: 2, jp: true, market: null },
  });
  expect(related(cat, null, seed)[0]).toMatchObject({ why: "Same artist", card: { pid: 3 } });
  expect(printings("gem:CBB5C-1901")).toContain("cat:675849");
});
