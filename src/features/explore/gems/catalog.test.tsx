import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { JsonRecord } from "~/lib/json";
import { cardDocId } from "~/features/cards/api";
import { findOnList, useAddCards } from "~/features/cards/create";
import { parseCard } from "~/features/cards/parse";
import { needsPriceCheck } from "~/features/cards/usePriceBackfill";
import { parseCatalog } from "~/features/catalog/catalog";
import { matchCatalog } from "~/features/catalog/match";
import { listLookup } from "../onList";
import { validateLiveSearch } from "../search";
import { gems, gemRows } from "./catalog";
import { packs } from "./packs";

const create = vi.hoisted(() =>
  vi.fn<(id: string, data: JsonRecord) => Promise<boolean>>().mockResolvedValue(true),
);
vi.mock("~/lib/supabase", () => ({ SUPABASE_URL: "https://x.supabase.co", supabase: {} }));
vi.mock("~/features/cards/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/features/cards/api")>()),
  useCards: () => ({ cards: [] }),
  useCardWrites: () => ({ create }),
}));
vi.mock("~/ui/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

it("keeps each Chinese printing, image and saved identity unique in release and collector order", () => {
  expect(packs.map((p) => gemRows(p.code, "", "").length)).toEqual([11, 196, 196, 196, 196, 136, 140, 115]);
  expect(gems.filter((d) => !d.gem.preview)).toHaveLength(1175);
  expect(new Set(gems.map((d) => d.id)).size).toBe(gems.length);
  expect(new Set(gems.map((d) => d.img)).size).toBe(gems.length);
  expect(new Set(gems.map((d) => cardDocId([d.name, d.set, d.number].join(" ")))).size).toBe(gems.length);
  const groups = new Map<string, number>();
  for (const [i, d] of gems.entries()) {
    const prev = gems[i - 1];
    if (prev) expect(prev.setId === d.setId ? prev.number > d.number : prev.gem.date > d.gem.date).toBe(true);
    expect(d.number).toMatch(/^\d\d \d\d\/\d\d$/);
    expect(d.gem.chinese).toMatch(/\p{Script=Han}/u);
    expect(d.rarity).toMatch(/^(●|◆|★{1,3})$/);
    expect(d.pid).toBeNull();
    expect(d.img).toContain(d.setId.toLowerCase() + "-");
    expect(d.img).toContain("-" + d.id.slice(-4) + (d.gem.preview ? "-07.png" : ".png"));
    if (d.gem.preview) continue;
    const group = d.setId + d.number.slice(0, 2);
    const remaining = groups.get(group) ?? Number(d.number.slice(-2));
    expect(Number(d.number.slice(3, 5))).toBe(remaining);
    groups.set(group, remaining - 1);
  }
  expect([...groups.values()].every((n) => n === 0)).toBe(true);
});

it("finds the exact volume, name in either language, artist, finish or two-part collector number", () => {
  expect(gemRows("CBB2C", "月亮伊布", "Master Ball").map((d) => d.id)).toEqual([
    "gem:CBB2C-0610",
    "gem:CBB2C-0609",
  ]);
  expect(gemRows("all", "CBB2C-0610 Umbreon", "")[0]?.number).toBe("06 10/15");
  expect(gemRows("CBB3C", "Gengar #03 05/07", "")[0]?.gem.finish).toBe("Master Ball");
  expect(gemRows("CBB8C", "miki kudo", "")).toHaveLength(7);
  expect(gemRows("CBB1C", "Sprigatito", "Shiny")).toHaveLength(1);
  expect(validateLiveSearch({ gems: "CBB9C" }).gems).toBeUndefined();
  expect(validateLiveSearch({ gems: "CBB7C", q: 2807 })).toMatchObject({ gems: "CBB7C", q: "2807" });
});

it("saves want and got in a collection without matching another finish or a TCGplayer product", async () => {
  const client = new QueryClient();
  const { result } = renderHook(() => useAddCards(), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  const [a, b] = gemRows("CBB2C", "Umbreon", "Master Ball");
  if (!a || !b) throw Error("Missing printings");
  await result.current.fromLive(a, "want", "Gems");
  await result.current.fromLive(b, "got", "Gems");
  expect(create).toHaveBeenCalledTimes(2);
  const saved = create.mock.calls.map(([id, data]) => parseCard(id, data));
  expect(saved[0]).toMatchObject({
    lang: "CN",
    number: a.number,
    img: a.img,
    status: "want",
    variant: "★ · Master Ball",
    collections: ["Gems"],
    slots: { Gems: 0 },
    tcgProduct: null,
  });
  expect(saved[1]).toMatchObject({ lang: "CN", number: b.number, img: b.img, status: "got" });
  expect(listLookup(saved.slice(0, 1))(b)).toBeNull();
  expect(findOnList(saved, b)).toBe(saved[1]);
  if (!saved[0]) throw Error("Missing saved printing");
  expect(needsPriceCheck(saved[0])).toBe(false);
  expect(matchCatalog(parseCatalog({ sets: [], cards: [], rarities: [] }), saved[0])).toHaveProperty(
    "reason",
  );
  client.clear();
});
it("finds adjacent same-finish printings by full and compact number, across volumes", () => {
  const pairs = gems
    .filter(
      (g, i) =>
        !g.gem.preview &&
        gems[i + 1]?.setId === g.setId &&
        gems[i + 1]?.name === g.name &&
        gems[i + 1]?.gem.finish === g.gem.finish,
    )
    .sort((a, b) => Number(b.gem.finish === "Master Ball") - Number(a.gem.finish === "Master Ball"))
    .slice(0, 10);
  expect(pairs).toHaveLength(10);
  for (const a of pairs) {
    for (const d of [a, gems[gems.indexOf(a) + 1]]) {
      if (!d) throw Error("Missing pair");
      for (const query of [d.id.slice(4), d.setId + " " + d.number, d.setId + " " + d.id.slice(-4)]) {
        expect(gemRows("all", query, "").map((x) => x.id)).toEqual([d.id]);
      }
    }
  }
});
