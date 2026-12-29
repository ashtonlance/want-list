import { expect, it, vi } from "vitest";
import { catalogQuery, catalogSource, parseCatalog, warmCatalog } from "./catalog";
import { hayOf, searchCatalog, warmSearch } from "./search";

const source = {
  sets: [
    ["Example", 0],
    ["Example JP", 1],
  ],
  rarities: ["Illustration rare", "Illustration Rare"],
  artists: ["Komiya", "KOMIYA"],
  cards: Array.from({ length: 8301 }, (_, i) => [
    i + 1,
    i === 8300 ? "Gengar" : "Lapras",
    i % 2,
    String(i),
    i % 2,
    1,
    i % 2,
  ]),
};

it("publishes the same complete catalog to the UI and ranking worker across batch boundaries", async () => {
  const raw = JSON.stringify(source);
  const request = vi.fn(() => Promise.resolve(new Response(raw)));
  vi.stubGlobal("fetch", request);
  try {
    warmCatalog();
    const got = await catalogQuery.queryFn();
    expect(request).toHaveBeenCalledTimes(1);
    expect(catalogSource(got)).toBe(raw);
    const worker = parseCatalog(source);
    expect(got.cards.length).toBe(source.cards.length);
    expect(got.artists).toEqual(worker.artists);
    expect(got.rarities).toEqual(worker.rarities);
    for (const i of [0, 2047, 2048, 8191, 8192, 8300]) {
      expect(got.cards[i]).toEqual(worker.cards[i]);
      expect(got.byPid.get(i + 1)).toBe(got.cards[i]);
    }
  } finally {
    vi.unstubAllGlobals();
  }
});

it("finds a late printing during idle search indexing and ignores obsolete warmup callbacks", () => {
  const cat = parseCatalog(source);
  const steps = warmSearch(cat);
  expect(steps.length).toBeGreaterThan(1);
  steps[0]?.();
  expect(warmSearch(cat)).toHaveLength(steps.length - 1);
  expect(searchCatalog(cat, "Gengar", false).map((c) => c.pid)).toEqual([8301]);
  steps.forEach((step) => step());
  expect(hayOf(cat)).toHaveLength(source.cards.length);
  expect(warmSearch(cat)).toHaveLength(0);
});
