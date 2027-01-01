import { expect, it } from "vitest";
import { parseCatalog } from "../catalog/catalog";
import { gems } from "../explore/gems/catalog";
import { gemKey, parseGuide } from "../explore/gems/prices";
import { scopeCards, sortCards } from "./filters";
import { clearFacets, facetCount, filterList, listCents, priceBounds, printingInfo } from "./listFacets";
import { ONE_COPY } from "./owned";
import { testCard } from "./testCard";
import { MANUAL_SOURCE } from "./types";

const market = (price: number) => ({
  productId: 264218,
  market: price,
  low: null,
  sub: "Holofoil",
  asOf: "2025-01-01",
});
const en = testCard({
  name: "Eevee",
  set: "Brilliant Stars Trainer Gallery",
  number: "TG11",
  priority: true,
  collections: ["Space"],
});
const jp = testCard({
  name: "Eevee",
  lang: "JP",
  tcgProduct: 571462,
  set: "VMAX Climax",
  number: "210",
  status: "got",
  owned: { ...ONE_COPY, qty: 2, paid: 4, value: 12 },
  collections: ["Space"],
});
const cn = testCard({
  name: "Umbreon",
  lang: "CN",
  set: "Gem Pack Vol. 2",
  number: "06 10/15",
  variant: "★ · Master Ball",
});
const cat = parseCatalog({
  sets: [
    ["Brilliant Stars Trainer Gallery", 0],
    ["VMAX Climax", 1],
  ],
  cards: [
    [264218, "Eevee", 0, "TG11", 0, 20, 0],
    [571462, "Eevee", 1, "210", 1, 11, 0],
  ],
  artists: ["Souichirou Gunjima"],
  rarities: ["Ultra Rare", "Character Rare"],
});
it("combines both inclusive bounds as one filter without turning missing prices into zero", () => {
  const zero = testCard({ ask: { kind: "price", source: MANUAL_SOURCE, amount: 0, asOf: "" } });
  const five = testCard({ tcg: market(5) });
  const below = testCard({ tcg: market(4.98) });
  const above = testCard({ tcg: market(5.01) });
  const near = testCard({ tcg: market(4.99) });
  const list = [en, zero, below, near, five, above];
  const range = { ...clearFacets, min: "4,99", max: "5.00" };
  expect(facetCount(range)).toBe(1);
  expect(filterList(list, range)).toEqual([near, five]);
  expect(filterList(list, { ...clearFacets, max: "0" })).toEqual([zero]);
  expect(filterList(list, { ...clearFacets, min: "5" })).toEqual([five, above]);
  expect(filterList(list, { ...clearFacets, missing: true })).toEqual([en]);
  expect(priceBounds({ ...range, max: "4" }).error).toBeTruthy();
  for (const min of ["-1", "not money", "1e2", "0.001", "1,000.50"])
    expect(priceBounds({ ...range, min }).error).toBeTruthy();
});
it("uses value per owned copy, never price paid, and sorts missing prices last both ways", () => {
  const cheap = testCard({ tcg: market(3) });
  expect(listCents(jp)).toBe(1200);
  expect(listCents({ ...jp, owned: { ...ONE_COPY, paid: 88 } })).toBeNull();
  expect(filterList([jp, cheap, en], { ...clearFacets, min: "12", max: "12", copies: true })).toEqual([jp]);
  expect(sortCards([en, jp, cheap], "low")).toEqual([cheap, jp, en]);
  expect(sortCards([en, cheap, jp], "high")).toEqual([jp, cheap, en]);
});
it("uses the matched Gem average only with a verified conversion and keeps direct USD ahead of estimates", () => {
  const raw = {
    source: "Cardmarket",
    currency: "EUR",
    asOf: "2025-01-01",
    items: { [gemKey(cn) ?? ""]: [1, "holo", 10, 1] },
  };
  const guide = parseGuide({ ...raw, fx: { source: "ECB", date: "2025-01-01", usdPerEur: 1.1126 } });
  expect(listCents(cn, guide)).toBe(1113);
  expect(listCents(cn, parseGuide(raw))).toBeNull();
  expect(listCents({ ...cn, variant: "★ · Poké Ball" }, guide)).toBeNull();
  expect(listCents({ ...cn, status: "got", owned: { ...ONE_COPY, value: 8 } }, guide)).toBe(800);
  const prices = new Map([cn, jp, en].map((c) => [c, listCents(c, guide)]));
  expect(filterList([cn, jp, en], { ...clearFacets, max: "11.13" }, undefined, prices)).toEqual([cn]);
  expect(sortCards([jp, en, cn], "low", prices)).toEqual([cn, jp, en]);
  expect(cn.tcg).toBeNull();
});
it("combines collection, cross-status search and exact printing metadata without guessing missing variants", () => {
  const other = { ...en, variant: "Reverse holo" };
  const list = scopeCards([en, jp, other, { ...en, collections: [] }], {
    q: "eevee",
    status: "want",
    coll: "Space",
  });
  expect(list).toEqual([en, jp, other]);
  const prints = printingInfo(list, cat, undefined, true);
  expect(prints.has(other)).toBe(false);
  const f = { ...clearFacets, artist: "SouichirouGunjima", fullArt: true };
  expect(filterList(list, f, prints)).toEqual([en, jp]);
  expect(filterList(list, { ...f, priority: true }, prints)).toEqual([en]);
  const combined = { ...f, language: "JP" as const, set: jp.set, rarity: "character rare", min: "10" };
  expect(facetCount(combined)).toBe(6);
  expect(filterList(list, combined, prints)).toEqual([jp]);
  expect(filterList(list, clearFacets)).toEqual(list);
});
it("keeps symbol rarities and different Gem finishes distinct", () => {
  const full = { ...cn, variant: "★★★ · Full art", number: "06 15/15" };
  const list = [cn, full, { ...cn, variant: full.variant }];
  const prints = printingInfo(list, undefined, new Map(gems.map((g) => [gemKey(g) ?? "", g])), true);
  expect(filterList(list, { ...clearFacets, language: "CN", rarity: "★" }, prints)).toEqual([cn]);
  expect(filterList(list, { ...clearFacets, fullArt: true }, prints)).toEqual([full]);
});
