import { expect, it, vi } from "vitest";
import { parseCatalog } from "../../catalog/catalog";
import { testCard } from "../../cards/testCard";
import { parsePick } from "../picks";
import { chineseFocus, mixedPage } from "./mix";
import { gems } from "../gems/catalog";
import { affinity, dailyPicks } from "./daily";
import { runJob } from "./background";
import type { Request } from "./compute";

it("keeps discovery occasional in every mixed page without forcing it or modifying exact decisions", () => {
  const pool = gems
    .slice(0, 36)
    .flatMap((g, i) => [parsePick(g.id, { ...g }, g), parsePick(String(i), { lang: i % 2 ? "JP" : "EN" })]);
  const result = mixedPage(pool, false);
  for (let i = 0; i < result.length; i++)
    expect(result.slice(i, i + 12).filter((p) => p.lang === "CN").length).toBeLessThanOrEqual(2);
  expect(result.filter((p) => p.lang === "JP")).toHaveLength(18);
  expect(result[0]).toBe(pool[0]);
  expect(pool.filter((p) => p.lang === "CN")).toHaveLength(36);
  expect(mixedPage(pool, true)).toEqual(pool);
  expect(chineseFocus((["JP", "CN", "EN", "EN"] as const).map((lang) => testCard({ lang })))).toBe(false);
  expect(chineseFocus(Array.from({ length: 4 }, () => testCard({ lang: "CN" })))).toBe(true);
});
it("favors repeated visual evidence over one stray seed", () => {
  const v = [127, 0];
  expect(
    affinity(v, [
      [90, 90],
      [86, 94],
      [84, 95],
    ]),
  ).toBeGreaterThan(affinity(v, [v, [0, 127], [0, 127]]));
});
it("reorders unseen visual neighbors for like and style feedback without suppressing an artist", () => {
  const catalog = parseCatalog({
    sets: [["Set", 0]],
    artists: ["Aya"],
    rarities: ["Rare"],
    cards: [1, 2, 3].map((i) => [i, "Card " + String(i), 0, String(i), 0, 2, 0]),
  });
  const art = {
    dims: 2,
    pids: new Uint32Array([1, 2, 3]),
    vectors: new Int8Array([127, 0, 116, 51, 0, 127]),
  };
  const coll = "Favorites";
  const rows = [1, 2, 3].map((i) =>
    parsePick("x" + String(i), { name: "Card " + String(i), coll, tcgProduct: i, illustrator: "Aya" }),
  );
  const rank = (like: boolean) => {
    const picks = rows.map((p, i) =>
      i
        ? p
        : {
            ...p,
            feedback: like ? ("more" as const) : ("style" as const),
            status: like ? ("new" as const) : ("passed" as const),
          },
    );
    return dailyPicks(
      { catalog, art, collections: [coll], cards: [], day: "2026-12-29", picks },
      [],
      [],
      [],
      new Map(),
    )
      .filter((p) => p.coll === coll && p.id !== "x1")
      .map((p) => p.id);
  };
  expect(rank(true)).toEqual(["x2", "x3"]);
  expect(rank(false)).toEqual(["x3", "x2"]);
});
it("ignores old worker replies after navigation and reuses a single catalog snapshot", async () => {
  const sent: Request[] = [];
  let answer: (i: number) => void = () => undefined;
  class FakeWorker {
    onmessage?: (message: unknown) => void;
    postMessage(request: Request) {
      sent.push(request);
      answer = (i) =>
        this.onmessage?.({ data: { id: sent[i]?.id, answer: { kind: "related", results: [i] } } });
    }
  }
  vi.stubGlobal("Worker", FakeWorker);
  try {
    const cat = parseCatalog({ cards: [], sets: [] });
    const job = { kind: "related" as const, seed: { name: "Test", id: "cat:1", illustrator: "" } };
    const controller = new AbortController();
    const first = runJob(cat, null, job, controller.signal);
    controller.abort();
    await expect(first).rejects.toMatchObject({ name: "AbortError" });
    const second = runJob(cat, null, job, new AbortController().signal);
    answer(0);
    answer(1);
    expect(await second).toEqual({ kind: "related", results: [1] });
    expect(sent[0]?.catalog).toBe(cat);
    expect(sent[1]?.catalog).toBeUndefined();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("spaces likely foreign reprints apart without losing either exact printing", () => {
  const catalog = parseCatalog({ cards: [], sets: [] });
  const coll = "Favorites";
  const picks = [1, 2, 3].map((i) =>
    parsePick("print" + String(i), {
      name: "Drowzee",
      coll,
      illustrator: "Tomokazu Komiya",
      lang: i === 2 ? "JP" : "EN",
      tcgProduct: i,
      rank: i,
    }),
  );
  const art = {
    dims: 2,
    pids: new Uint32Array([1, 2, 3]),
    vectors: new Int8Array([127, 0, 114, 56, 0, 127]),
  };
  const order = dailyPicks(
    { catalog, art, collections: [coll], cards: [], day: "2026-12-29", picks },
    [],
    [],
    [],
    new Map(),
  )
    .filter((p) => p.coll === coll)
    .map((p) => p.tcgProduct);
  expect(order.slice(0, 2)).toContain(3);
  expect(order.sort()).toEqual([1, 2, 3]);
});
