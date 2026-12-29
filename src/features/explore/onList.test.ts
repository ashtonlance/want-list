import { it, expect } from "vitest";
import { testCard } from "~/features/cards/testCard";
import { listLookup } from "./onList";
import { gems } from "./gems/catalog";
import { printingId } from "~/features/cards/create";
import { restoreRow } from "~/data/useDocs";
it("never switches a conflicting product, foil or language by slug", () => {
  const c = testCard({ tcgProduct: 123, collections: ["Family"], slots: { Family: 3 } });
  const f = listLookup([c]);
  const query = { ...c, pid: 123, jp: false };
  expect(f(query)).toBe(c);
  expect(f({ ...query, pid: 456 })).toBeNull();
  expect(f({ ...query, jp: true })).toBeNull();
  expect(listLookup([{ ...c, variant: "Reverse holo" }])(query)).toBeNull();
  expect(printingId([c], c.id, 456)).not.toBe(c.id);
  expect(c.slots).toEqual({ Family: 3 });
});
it("requires the exact Gem finish even with a matching name and collector number", () => {
  const g = gems.find((x) => x.id === "gem:CBB2C-0610");
  if (!g) throw Error("Missing Gem");
  const c = testCard({
    lang: "CN",
    name: g.name,
    set: g.set,
    number: g.number,
    variant: g.rarity + " · " + g.gem.finish,
  });
  expect(listLookup([c])(g)).toBe(c);
  expect(listLookup([{ ...c, variant: "Other" }])(g)).toBeNull();
});
it("rolls back just the failed row without losing a concurrent layout change", () => {
  const a = { id: "a", data: { name: "Before" } },
    b = { id: "b", data: { slots: [1, 2] } };
  const changed = { ...b, data: { slots: [2, 1] } };
  expect(restoreRow([changed], [a, b], "a")).toEqual([a, changed]);
  expect(restoreRow([a, changed], [b], "a")).toEqual([changed]);
});
