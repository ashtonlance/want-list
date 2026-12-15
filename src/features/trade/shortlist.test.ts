import { expect, it } from "vitest";
import { parseCard } from "~/features/cards/parse";
import { filterTradeCards, parseShortlist, printingLine, samePrinting, toTradeCard } from "./shortlist";

const jp = parseCard("jp", {
  name: "Gengar",
  set: "Darkness",
  number: "016/099",
  variant: "Reverse Holofoil",
  lang: "JP",
  status: "want",
  tcgProduct: 123456,
  ask: { kind: "market", amount: 19.5 },
  note: "Not needed at the trade table",
  collections: ["Don't store this"],
});

it("stores just the exact printing, art pointer and estimate needed at the table", () => {
  const item = toTradeCard(jp);
  expect(printingLine(item)).toBe("JP · Darkness · #016/099 · Reverse Holofoil");
  expect(item.price).toBe(19.5);
  expect(item).not.toHaveProperty("note");
  expect(item).not.toHaveProperty("collections");
  expect(samePrinting(jp, item)).toBe(true);
  expect(samePrinting({ ...jp, variant: "" }, item)).toBe(false);
  expect(samePrinting({ ...jp, number: "116/099" }, item)).toBe(false);
});

it("combines name, collector number, language and strict under-$20 with no unknown prices", () => {
  const card = toTradeCard(jp);
  const rows = [
    card,
    { ...card, id: "other-number", number: "116/099" },
    { ...card, id: "other-lang", lang: "EN" as const },
    { ...card, id: "exact-cap", price: 20 },
    { ...card, id: "no-price", price: null },
    { ...card, id: "bogus-zero", price: 0 },
  ];
  expect(filterTradeCards(rows, { query: "Gengar #16", language: "JP", underTwenty: true })).toEqual([card]);
});

it("can restore a local snapshot and ignores corrupt/duplicate rows", () => {
  const item = toTradeCard(jp);
  expect(parseShortlist(JSON.stringify([item, { ...item, name: "duplicate" }, { id: "broken" }]))).toEqual([
    item,
  ]);
  expect(parseShortlist("unparseable")).toEqual([]);
});
