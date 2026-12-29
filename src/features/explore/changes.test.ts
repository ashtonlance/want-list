import { expect, it } from "vitest";
import { testCard } from "../cards/testCard";
import { changesToday } from "./changes";

const day = "2026-12-29";
const card = testCard({ tcg: { market: 2, low: null, sub: "Normal", asOf: day, productId: 42 } });
const history = {
  days: ["2026-12-26", "2026-12-27", "2026-12-28", day],
  items: { "42": { Normal: [null, null, 250, 200], Holofoil: [null, null, null, 990] } },
  asOf: day,
  released: {},
};
it("only uses dated observations of the same wanted finish", () => {
  expect(changesToday([card, card], history, day).map((c) => c.reason)).toEqual([
    "$2.50 on Dec 28, 2026 → $2.00",
  ]);
  expect(
    changesToday(
      [
        { ...card, lang: "CN" },
        { ...card, status: "got" },
      ],
      history,
      day,
    ),
  ).toEqual([]);
  expect(changesToday([card], history, "2026-12-30")).toEqual([]);
  expect(
    changesToday([card], { ...history, items: { "42": { Normal: [null, null, null, 200] } } }, day)[0]
      ?.reason,
  ).toContain("First quote");
  expect(
    changesToday([card], { ...history, items: { "42": { Normal: [100, null, null, 200] } } }, day),
  ).toEqual([]);
});
