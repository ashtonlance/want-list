import { expect, it } from "vitest";
import { testCard } from "~/features/cards/testCard";
import { parseCatalog } from "~/features/catalog/catalog";
import { artistRows, galleryCards } from "./artists";

const cat = parseCatalog({
  sets: [
    ["Forest", 0, "2026-01-02"],
    ["Forest", 1, "2026-01-01"],
  ],
  artists: ["Miki Tanaka", "MikiTanaka", "Second"],
  cards: [
    [10, "A", 0, "1", 0, 1, 0],
    [11, "A", 1, "1", 0, 1, 1],
    [12, "A", 0, "1", 0, 1, 2],
    [13, "B", 0, "2", 0, 1],
  ],
});
const rows = artistRows(cat, "MIKI TANAKA");

it("includes both languages and spelling variants without uncredited or unrelated cards", () => {
  expect(rows).toEqual([0, 1]);
  expect(artistRows(cat, "Unknown")).toEqual([]);
});

it("marks the exact printing, prefers ownership, and matches manual cards by language", () => {
  const cards = [
    testCard({ tcgProduct: 10, status: "got" }),
    testCard({ tcgProduct: 10, status: "want" }),
    testCard({ name: "A", set: "Forest", number: "001", lang: "JP" }),
  ];
  const gallery = galleryCards(cat, rows, cards);
  expect(gallery.owned).toEqual([0]);
  expect(gallery.wanted).toEqual([1]);
  expect(gallery.marks.get(10)?.status).toBe("got");
});

it("doesn't transfer a mark to another product with the same name, number and set", () => {
  const gallery = galleryCards(cat, rows, [
    testCard({ name: "A", set: "Forest", number: "1", tcgProduct: 12 }),
  ]);
  expect(gallery.wanted).toEqual([]);
});
