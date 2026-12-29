import { expect, it } from "vitest";
import { testCard } from "../../cards/testCard";
import { parseCatalog } from "../../catalog/catalog";
import { gems } from "../gems/catalog";
import { parsePick } from "../picks";
import { distinct } from "./identity";
import { mixedPage, newArtFirst, printingFocus } from "./mix";
import { dailyPicks } from "./daily";

const cat = parseCatalog({
  sets: [
    ["Brilliant Stars Trainer Gallery", 0],
    ["VMAX Climax", 1],
  ],
  cards: [
    [264218, "Eevee", 0, "TG11", 0, 0],
    [571462, "Eevee", 1, "210", 0, 0],
  ],
  rarities: ["Rare"],
});
it("puts fresh art above even pinned variants across languages and collections, preserving exact identities", () => {
  const g = gems.find((x) => x.id === "gem:CBB7C-2602");
  if (!g) throw new Error("missing Gem");
  const cn = parsePick("gem", { ...g }, g);
  const jp = parsePick("jp", { lang: "JP", tcgProduct: 571462, name: "Eevee" });
  const en = parsePick("en", { lang: "EN", tcgProduct: 509949, name: "Cleffa" });
  const other = parsePick("other", { lang: "JP", name: "Eevee", tcgProduct: 709271 });
  const cards = [
    testCard({ tcgProduct: 264218, collections: ["Other"] }),
    testCard({ id: "2", tcgProduct: 567067, lang: "JP", status: "got" }),
    testCard({
      id: "3",
      lang: "CN",
      set: g.set,
      name: g.name,
      number: g.number,
      variant: g.rarity + " · " + g.gem.finish,
    }),
  ];
  const linked = parsePick("linked", { lang: "JP", tcgProduct: 628650 });
  const unlinked = parsePick("different", { lang: "JP", tcgProduct: 726565 });
  const picks = [jp, en, linked, other, unlinked];
  expect(newArtFirst(picks, cards)).toEqual([other, unlinked, jp, en, linked]);
  expect(newArtFirst(picks, [])).toEqual(picks);
  expect(newArtFirst([cn, other], [testCard({ tcgProduct: 675831 })])).toEqual([other, cn]);
  const daily = dailyPicks(
    { catalog: cat, cards, collections: [], picks, day: "2026-12-29" },
    [],
    [],
    picks.map((x) => x.id),
    new Map(),
  );
  expect(newArtFirst(daily, cards)[0]?.id).toBe("other");
  expect(picks.map((p) => p.id)).toEqual(["jp", "en", "linked", "other", "different"]);
});
it("replaces a repeat-heavy first page while keeping Japanese and Chinese options accessible", () => {
  const pairs = [
    [264218, 571462],
    [509949, 567067],
    [517045, 566544],
    [502549, 566515],
    [502556, 566513],
    [513721, 566518],
    [516997, 566511],
    [516998, 566512],
  ] as const;
  const cards = pairs.map(([pid], i) =>
    testCard({ id: String(i), tcgProduct: pid, status: i % 2 ? "got" : "want" }),
  );
  const variants = pairs.map(([, pid]) => parsePick(String(pid), { tcgProduct: pid, lang: "JP" }));
  const newer = Array.from({ length: 12 }, (_, i) =>
    parsePick("new" + String(i), { tcgProduct: i + 1, lang: i % 2 ? "JP" : "EN" }),
  );
  const pinned = [...variants, ...newer];
  const page = mixedPage(distinct(newArtFirst(pinned, cards)), false);
  expect(page.slice(0, 12)).toEqual(newer);
  expect(page.slice(12)).toEqual(variants);
  for (const title of ["Eevee printings", "Variants", "Gem Packs", "Japanese", "VMAX Climax", "Master set"])
    expect(printingFocus(title, cat)).toBe(true);
  expect(printingFocus("Eevee", cat)).toBe(false);
});
it("updates the current feed on a new snapshot, including a pass through Want, Got and removal", () => {
  const original = parsePick("jp", { lang: "JP", name: "Eevee", tcgProduct: 571462 });
  const different = parsePick("other", { lang: "JP", name: "Eevee", tcgProduct: 709271 });
  const picks = [original, different];
  const card = testCard({ name: "Eevee", tcgProduct: 264218 });
  expect(newArtFirst(picks, [card])).toEqual([different, original]);
  expect(newArtFirst(picks, [{ ...card, status: "got" }])).toEqual([different, original]);
  expect(newArtFirst(picks, [])).toEqual([original, different]);
});
