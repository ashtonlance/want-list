import { expect, it } from "vitest";
import { parseCard } from "~/features/cards/parse";
import { browseSetKey, parseCatalog } from "~/features/catalog/catalog";
import { buildChecklist, checklistSlots, isCollected } from "./model";

const catalog = parseCatalog({
  sets: [
    ["Sample", 0, "2025-02-08"],
    ["Sample", 1, "2025-02-07"],
    ["Another", 0, "2025-01-30"],
  ],
  rarities: ["Common", "Double Rare", "Illustration Rare", "Special Illustration Rare", "Uncommon"],
  upcoming: [["Next", 0, "2099-02-06"]],
  cards: [
    [11, "Eevee", 0, "001/003", 0, 0.18],
    [12, "Umbreon ex", 0, "002", 1, 3.25],
    [13, "Master Ball", 0, "003", 4, 0.25],
    [14, "Eevee", 0, "004/003", 2, 24.5],
    [15, "Umbreon ex", 0, "005/003", 3, 31],
    [16, "Eevee (Master Ball Pattern)", 0, "001", 0, 14],
    [17, "Eevee", 0, "001", 0, 0.19],
    [18, "Eevee", 1, "001", 0, 0.26],
    [19, "Eevee", 2, "001", 0, 0.27],
    [11, "Eevee", 0, "001/003", 0, 0.18],
  ],
});
const key = browseSetKey("Sample", false);
const sample = { key, jp: false, released: true, date: "2025-02-08" };

it("separates the numbered main set, secrets, and foil variants without mixing languages or duplicate IDs", () => {
  const groups = buildChecklist(catalog, sample, []);
  expect(groups.main.map((r) => r.printing.pid)).toEqual([11, 12, 13]);
  expect(groups.secret.map((r) => r.printing.pid)).toEqual([14, 15]);
  expect(groups.variants.map((r) => r.printing.pid)).toEqual([17, 16]);
  expect(
    buildChecklist(catalog, { ...sample, key: browseSetKey("Sample", true), jp: true }, []).main[0]?.printing
      .pid,
  ).toBe(18);
  expect(buildChecklist(catalog, { ...sample, released: false }, [])).toEqual({
    main: [],
    secret: [],
    variants: [],
  });
});

it("counts only owned exact catalog printings and never promotes a reverse finish or another language", () => {
  const groups = buildChecklist(catalog, sample, [
    parseCard("want", { tcgProduct: 11, status: "want", lang: "EN" }),
    parseCard("reverse", { tcgProduct: 11, status: "got", lang: "EN", variant: "Reverse Holofoil" }),
    parseCard("wrong-language", { tcgProduct: 12, status: "got", lang: "JP" }),
    parseCard("main-ball", { tcgProduct: 13, status: "got", lang: "EN" }),
    parseCard("foil", { tcgProduct: 16, status: "got", lang: "EN", variant: "Master Ball Pattern" }),
    parseCard("another", { tcgProduct: 19, status: "got", lang: "EN" }),
    parseCard("unlinked", { name: "Umbreon ex", number: "2", set: "Sample", status: "got", lang: "EN" }),
  ]);
  expect(groups.main.filter(isCollected).map((r) => r.tracked?.id)).toEqual(["main-ball"]);
  expect(groups.variants.filter(isCollected).map((r) => r.tracked?.id)).toEqual(["foil"]);
  expect(groups.main[0]?.tracked?.id).toBe("want");
  expect(groups.main[1]?.tracked).toBeUndefined();
});

it("prepares linked and exact catalog slots without creating any want records", () => {
  const { main } = buildChecklist(catalog, sample, [
    parseCard("ours", { status: "got", lang: "EN", tcgProduct: 12, variant: "Unlimited Holofoil" }),
  ]);
  expect(checklistSlots(catalog, main, 4)).toEqual([
    { k: "w", pid: 11, n: "Eevee", no: "001/003", s: "Sample", jp: false, r: "Common", m: 0.18 },
    { k: "c", id: "ours" },
    { k: "w", pid: 13, n: "Master Ball", no: "003", s: "Sample", jp: false, r: "Uncommon", m: 0.25 },
    null,
  ]);
});

it("recognizes a complete modern rarity tail but never guesses from a high collector number alone", () => {
  const modern = {
    sets: [["Modern", 1, "2026-11-27"]],
    rarities: ["Common", "Double Rare", "Art Rare", "Super Rare", "Special Art Rare"],
    cards: [
      [101, "Pikachu", 0, "1", 0],
      [102, "Eevee ex", 0, "2", 1],
      [103, "Mew", 0, "3", 2],
      [104, "Eevee ex", 0, "2", 3],
      [105, "Mew", 0, "4", 4],
    ],
  };
  const set = { key: browseSetKey("Modern", true), jp: true, released: true, date: "2026-11-27" };
  const groups = buildChecklist(parseCatalog(modern), set, []);
  expect(groups.main.map((r) => r.printing.pid)).toEqual([101, 102]);
  expect(groups.secret.map((r) => r.printing.pid)).toEqual([103, 105]);
  expect(groups.variants.map((r) => r.printing.pid)).toEqual([104]);
  // If the low-number run is not complete, avoid making a speculative numbered split.
  const incomplete = buildChecklist(parseCatalog({ ...modern, cards: modern.cards.slice(1) }), set, []);
  expect(incomplete.main.map((r) => r.printing.pid)).toEqual([102, 103, 105]);
  expect(incomplete.secret).toEqual([]);
});
