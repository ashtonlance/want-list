import { describe, expect, it } from "vitest";
import { startingSlots } from "./slots";

describe("startingSlots", () => {
  it("gives two empty pages for a blank binder", () => {
    expect(startingSlots(9)).toEqual(Array.from({ length: 18 }, () => null));
  });
  it("fills pockets in order and pads the last page", () => {
    const ids = Array.from({ length: 20 }, (_, i) => `c${String(i)}`);
    const slots = startingSlots(9, ids);
    expect(slots).toHaveLength(27);
    expect(slots.slice(0, 20)).toEqual(ids.map((id) => ({ k: "c", id })));
    expect(slots.slice(20).every((s) => s === null)).toBe(true);
  });
  it("keeps two pages when a few cards fit on the first", () => {
    const slots = startingSlots(4, ["a", "b"]);
    expect(slots).toEqual([{ k: "c", id: "a" }, { k: "c", id: "b" }, null, null, null, null, null, null]);
  });
});

import { swapSlots, repage, fillEmpty } from "./slots";
it("moves and swaps across pages without losing gaps or changing the source layout", () => {
  const slots = startingSlots(4, ["a", "b", "c", "d", "e"]);
  const next = swapSlots(slots, 0, 4);
  expect(next[0]).toEqual({ k: "c", id: "e" });
  expect(swapSlots(next, 4, 0)).toEqual(slots);
  const moved = swapSlots(slots, 0, 7);
  expect(moved[0]).toBeNull();
  expect(moved[7]).toEqual(slots[0]);
  expect(repage(moved, 9).slice(0, 8)).toEqual(moved);
  expect(fillEmpty(moved, 4, ["extra"])[0]).toEqual({ k: "c", id: "extra" });
  expect(slots[0]).toEqual({ k: "c", id: "a" });
});
