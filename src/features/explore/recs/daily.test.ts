import { it, expect } from "vitest";
import { parseCatalog } from "~/features/catalog/catalog";
import { testCard } from "~/features/cards/testCard";
import { gems } from "../gems/catalog";
import { parsePick, pickListCard, statusPatch } from "../picks";
import { artKey, currentPick, dailyPicks, distinct, printKey } from "./daily";
import { titleIntent } from "./title";
import { vectorFor } from "./visual";
import { namesScene } from "./look";

const catalog = parseCatalog({
  asOf: "2026-12-23",
  sets: [
    ["Set", 0, "2024-06-01"],
    ["JP set", 1, "2024-01-01"],
  ],
  artists: ["Aya"],
  rarities: ["Rare", "Illustration Rare"],
  cards: [
    [1, "Eevee", 0, "1", 0, 3, 0],
    [2, "Jolteon", 0, "2", 1, 0, 0],
    [3, "Espeon", 1, "3", 1, 19, 0],
  ],
});
const base = { catalog, collections: ["Eevee family"], cards: [], day: "2026-12-29", picks: [] };
it("keeps alternate printings separate in saves and history, and collapses after language filtering", () => {
  const g = gems.find((x) => x.id === "gem:CBB7C-2602");
  if (!g) throw new Error("missing Gem fixture");
  const cn = { ...parsePick("cn", { ...g, coll: "Chinese" }, g), auto: true };
  const en = parsePick("en", { lang: "EN", tcgProduct: 675831, market: 13 });
  const jp = parsePick("jp", { lang: "JP", tcgProduct: 628650, market: 4 });
  const items = [en, jp, cn];
  expect(new Set(items.map(artKey)).size).toBe(1);
  expect(new Set(items.map(printKey)).size).toBe(3);
  expect(distinct(items)).toEqual([en]);
  expect(distinct(items.filter((p) => p.lang === "JP"))).toEqual([jp]);
  expect(distinct([en, { ...cn, status: "passed" }])).toHaveLength(2);
  const patch = statusPatch(cn, "passed");
  const restored = currentPick(cn.id, { ...patch, market: 99, tcgProduct: 675831 }, catalog);
  expect(restored).toMatchObject({
    gemCard: g,
    lang: "CN",
    market: null,
    status: "passed",
    number: "26 02/07",
    tcgProduct: null,
  });
  expect(currentPick(cn.id, { ...patch, finish: "Type" }, catalog)).toBeNull();
  const card = testCard({
    name: g.name,
    set: g.set,
    number: g.number,
    lang: "CN",
    variant: g.rarity + " · " + g.gem.finish,
  });
  expect(pickListCard([card], cn)).toBe(card);
  expect(pickListCard([{ ...card, variant: g.rarity + " · Prism" }], cn)).toBeNull();
  expect(vectorFor({ pids: new Uint32Array(), vectors: new Int8Array(), dims: 48 }, g.id)).toHaveLength(48);
});
it("uses exact CN finishes, prefers actual full art and includes real unpriced previews", () => {
  const coll = "Chinese Eevee";
  const pool = dailyPicks({ ...base, collections: [coll] }, [], [], [], new Map());
  const cn = pool.filter((p) => p.coll === coll);
  expect(cn[0]?.gemCard?.gem.finish).toBe("Full art");
  expect(cn.every((p) => p.lang === "CN" && !p.tcgProduct && !p.market)).toBe(true);
  expect(pool.some((p) => p.gemCard?.gem.preview && p.preview && !p.market)).toBe(true);
});
it("requires matching preview language and a source and rejects reference artwork", () => {
  const row = {
    id: "preview",
    published: base.day,
    name: "Eevee",
    lang: "EN" as const,
    imageLang: "EN" as const,
    set: "Soon",
    number: "12",
    image: "https://example.org/card.jpg",
    source: "https://example.org/post",
  };
  const out = dailyPicks(
    base,
    [],
    [
      row,
      { ...row, id: "mismatch", imageLang: "JP" },
      { ...row, id: "unknown", source: "" },
      { ...row, id: "reference", artworkPrint: { lang: "JP", number: "1", set: "Other" } },
    ],
    [],
    new Map(),
  );
  expect(out.filter((p) => p.revealId).map((p) => p.id)).toEqual(["preview"]);
});
it("identifies missing evolutions, stabilizes exposed cards and avoids repeats", () => {
  const input = {
    ...base,
    cards: [testCard({ name: "Eevee", collections: base.collections, tcgProduct: 1 })],
  };
  const suggestions = ["Jolteon", "Espeon"].map((name, i) => ({
    ...parsePick(name, { name, coll: "Eevee family", lang: i ? "JP" : "EN", tcgProduct: i + 2 }),
    score: 12 - i,
  }));
  const first = dailyPicks(input, suggestions, [], [], new Map());
  expect(first[0]).toMatchObject({ name: "Jolteon", reason: "Missing evolution · Eevee family" });
  const recent = new Set(suggestions.slice(0, 1).map(artKey));
  expect(dailyPicks({ ...input, recent }, suggestions, [], [], new Map())[0]?.name).toBe("Espeon");
  expect(dailyPicks({ ...input, recent }, suggestions, [], ["Jolteon"], new Map())[0]?.name).toBe("Jolteon");
});
it("recognizes explicit metadata without turning ambiguous scenes into a Pokémon", () => {
  expect(titleIntent("Forest", catalog).family).toBeNull();
  expect(namesScene("Forest")).toBe(true);
  expect(namesScene("Ghostly")).toBe(true);
  expect(titleIntent("Art by Aya", catalog).artist).toBe("Aya");
  expect(titleIntent("Set", catalog).set).toBe("Set");
  expect(titleIntent("Illustration Rare", catalog).rarity).toBe("Illustration Rare");
  expect(titleIntent("XY era", catalog).era).toBeDefined();
});
