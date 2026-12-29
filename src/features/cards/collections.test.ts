import { describe, expect, it } from "vitest";
import { allCollections } from "./collections";
import { NO_ASK, type Card } from "./types";

const card = (id: string, collections: string[]): Card => ({
  id,
  name: "Gengar",
  number: "5",
  variant: "",
  set: "Fossil",
  lang: "EN",
  note: "",
  addedAt: "2026-11-01",
  ask: NO_ASK,
  deal: null,
  listing: null,
  dhUrl: null,
  img: null,
  imgSource: "",
  priority: false,
  status: "want",
  checkRequested: false,
  tcgProduct: null,
  noPrice: null,
  order: null,
  collections,
  slots: {},
  tcg: null,
  owned: null,
});

describe("allCollections", () => {
  it("alphabetizes legacy saved names and card-only names together, including empty collections", () => {
    const got = allCollections([card("a", ["Zebra", "Spooky"]), card("b", ["Apple"])], ["Spooky", "Kids"]);
    expect(got.map((c) => [c.name, c.total])).toEqual([
      ["Apple", 1],
      ["Kids", 0],
      ["Spooky", 1],
      ["Zebra", 1],
    ]);
  });
});
it("counts only priced wants in a mixed collection", () => {
  const wants = Array.from({ length: 5 }, (_, i) => card(String(i), ["Family"]));
  const first = wants[0];
  if (!first) throw Error();
  first.tcg = { productId: 1, market: 18.28, sub: "Normal", low: null, asOf: "2026-12-01" };
  expect(allCollections([...wants, { ...first, id: "owned", status: "got" }])[0]).toMatchObject({
    total: 6,
    got: 1,
    priced: 1,
    cost: 18.28,
  });
});
