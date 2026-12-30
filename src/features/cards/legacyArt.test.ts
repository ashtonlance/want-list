import { it, expect } from "vitest";
import { parseCatalog } from "../catalog/catalog";
import { parsePick } from "../explore/picks";
import { newArtFirst } from "../explore/recs/mix";
import { printingMatches, savedArtwork } from "./printingMatches";
import { testCard } from "./testCard";
const data = {
  sets: [
    ["Brilliant Stars Trainer Gallery", 0],
    ["VMAX Climax", 1],
  ],
  cards: [
    [264218, "Eevee", 0, "TG11", 0, 0],
    [571462, "Eevee", 1, "210", 1, 0],
  ],
  rarities: ["Ultra Rare", "Character Rare"],
};
const cat = parseCatalog(data);
const en = testCard({
  name: "Eevee",
  set: "Brilliant Stars Trainer Gallery",
  number: "TG11",
  collections: ["Space"],
});
const jp = parsePick("jp", {
  name: "Eevee",
  tcgProduct: 571462,
  lang: "JP",
  set: "VMAX Climax",
  number: "210",
  rarity: "Character Rare",
});
const fresh = parsePick("fresh", { name: "Eevee", tcgProduct: 709271, lang: "JP" });
it("resolves an unpriced legacy row only after catalog load, without changing it or a pinned printing", () => {
  const cards = [Object.freeze(en)];
  const before = structuredClone(cards);
  expect(printingMatches(cards, jp, "Space")).toEqual([]);
  expect(savedArtwork(cards, 571462)).toBe(false);
  expect(printingMatches(cards, jp, "Space", cat)[0]?.title).toBe("Same art in Space · Want");
  expect(savedArtwork(cards, 571462, cat)).toBe(true);
  const picks = [jp, fresh];
  expect(newArtFirst(picks, cards, cat)).toEqual([fresh, jp]);
  expect(picks).toEqual([jp, fresh]);
  expect(cards).toEqual(before);
  expect(printingMatches(cards, jp, "Space")).toEqual([]);
  expect(savedArtwork([], 571462, cat)).toBe(false);
});
it("also resolves Japanese Got rows and preserves explicit identities", () => {
  const got = testCard({
    name: "Eevee",
    set: "VMAX Climax",
    lang: "JP",
    number: "#210",
    variant: "Character Rare",
    status: "got",
    id: "jp",
  });
  expect(printingMatches([got], en, "Space", cat)[0]).toMatchObject({
    alternate: true,
    status: "Got",
    here: false,
  });
  expect(savedArtwork([got], 264218, cat)).toBe(true);
  expect(printingMatches([en], { ...en, id: "other", tcgProduct: 264218 }, "Space", cat)[0]?.alternate).toBe(
    false,
  );
  expect(printingMatches([{ ...en, tcgProduct: 709271 }], jp, "Space", cat)).toEqual([]);
});
it("rejects a competing product even outside the verified map and invalidates on catalog refresh", () => {
  const ambiguous = parseCatalog({
    ...data,
    cards: [...data.cards, [999999, "Eevee (Stamped)", 0, "TG11", 0, 0]],
  });
  const cards = [en];
  expect(savedArtwork(cards, 571462, cat)).toBe(true);
  expect(printingMatches(cards, jp, "Space", ambiguous)).toEqual([]);
  expect(newArtFirst([jp, fresh], cards, ambiguous)).toEqual([jp, fresh]);
  expect(savedArtwork(cards, 571462, cat)).toBe(true);
});
it("requires exact identifying fields and a compatible variant for either direction", () => {
  for (const patch of [
    { variant: "Reverse Holo" },
    { name: "Eevee V" },
    { set: "Brilliant Stars" },
    { number: "TG11/30" },
    { number: "" },
    { lang: "JP" },
  ] as const) {
    const incompatible = { ...en, ...patch };
    expect(printingMatches([incompatible], jp, "Space", cat)).toEqual([]);
    expect(savedArtwork([incompatible], 571462, cat)).toBe(false);
    expect(printingMatches([testCard({ tcgProduct: 571462, id: "jp" })], incompatible, "Space", cat)).toEqual(
      [],
    );
  }
  expect(savedArtwork([{ ...en, variant: "ultra rare" }], 571462, cat)).toBe(true);
});
it("does not flash a false match while a failed finish price check supplies a tentative product", () => {
  const reverse = { ...en, variant: "Reverse Holo" };
  const pending = { ...reverse, tcgProduct: 264218, noPrice: { reason: "No listing", at: "2026-12-30" } };
  for (const row of [reverse, pending, reverse]) {
    expect(printingMatches([row], jp, "Space", cat)).toEqual([]);
    expect(savedArtwork([row], 571462, cat)).toBe(false);
  }
  expect(savedArtwork([{ ...pending, variant: "Ultra Rare" }], 571462, cat)).toBe(true);
  expect(savedArtwork([{ ...pending, variant: "Ultra Rare", tcgProduct: 709271 }], 571462, cat)).toBe(false);
});
