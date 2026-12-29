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
it("keeps the closest neighbor ahead of weaker new artists, years and species", () => {
  const cat = parseCatalog({
    sets: [
      ["S", 0, "2024-01-01"],
      ["J", 1, "2020-02-05"],
    ],
    artists: ["A", "B"],
    cards: [
      [1, "Pikachu", 0, "1", 0, 0, 0],
      [2, "Pikachu", 0, "2", 0, 0, 0],
      [3, "Zubat", 1, "3", 0, 0, 1],
      [4, "Bulbasaur", 0, "4", 0, 0, 0],
    ],
  });
  const index = {
    pids: Uint32Array.of(1, 2, 3, 4),
    dims: 2,
    vectors: Int8Array.of(127, 0, 113, 58, 74, 103, 0, 127),
  };
  const result = related(cat, index, { id: "cat:1", name: "Pikachu", illustrator: "A" });
  expect(result.slice(0, 3).map((m) => m.card.pid)).toEqual([2, 3, 4]);
  expect(result[2]?.why).toBe("Same artist");
});
it("does not fill neighboring slots with nearly identical foil and stamp variants", () => {
  const cat = parseCatalog({
    sets: [["S", 0, "2024-01-01"]],
    cards: [
      [1, "Sawsbuck", 0, "12", 0, 0],
      [2, "Meganium", 0, "10", 0, 0],
      [3, "Meganium - 010/132 (Cosmos Holo)", 0, "10", 0, 0],
      [4, "Meganium", 0, "21", 0, 0],
    ],
  });
  const index = {
    pids: Uint32Array.of(1, 2, 3, 4),
    dims: 2,
    vectors: Int8Array.of(127, 0, 103, 74, 100, 78, 98, -80),
  };
  const result = related(cat, index, { id: "cat:1", name: "Sawsbuck", illustrator: "" });
  expect(result.filter((m) => m.why === "Similar art").map((m) => m.card.pid)).toEqual([2, 4]);
  expect(result.slice(2).every((m) => m.why === "Same name")).toBe(true);
});
