import { artistOf, setOf, realPrice, type Catalog } from "~/features/catalog/catalog";
import { gems } from "../gems/catalog";
import { parsePick, type PickCard } from "../picks";
import { illustration } from "./illustrations";

// Exact checklist ID and set/number/finish must still agree when a saved decision is read.
const byId = new Map(gems.map((g) => [g.id, g]));

export const printKey = (p: PickCard) =>
  p.gemCard?.id ?? (p.tcgProduct ? "cat:" + String(p.tcgProduct) : (p.tcgdexId ?? p.id));
export const artKey = (p: PickCard) => illustration(printKey(p));
export function currentPick(id: string, data: Record<string, unknown>, cat?: Catalog) {
  if (data.lang === "CN") {
    const g = typeof data.gemId === "string" ? byId.get(data.gemId) : undefined;
    if (
      !g ||
      (data.finish !== undefined && g.gem.finish !== data.finish) ||
      data.number !== g.number ||
      data.set !== g.set ||
      data.name !== g.name
    )
      return null;
    return {
      ...parsePick(id, data, g),
      release: g.gem.date,
      preview: g.gem.preview,
      market: null,
      priceAsOf: "",
      tcgProduct: null,
      tcgdexId: null,
      img: g.img,
      rarity: g.rarity,
      illustrator: g.illustrator,
    };
  }
  const p = parsePick(id, data);
  const c = p.tcgProduct ? cat?.byPid.get(p.tcgProduct) : null;
  if (!cat || !c) return p;
  const set = setOf(cat, c);
  if (set.jp !== (p.lang === "JP")) return { ...p, tcgProduct: null, market: null, priceAsOf: "" };
  return {
    ...p,
    illustrator: artistOf(cat, c) || p.illustrator,
    market: realPrice(c.market) || null,
    priceAsOf: cat.asOf,
    release: set.date,
  };
}
/** Keep one representative per illustration in the daily feed, not in the underlying catalog. */
export function distinct(picks: PickCard[]) {
  const seen = new Set<string>();
  return picks.filter((p) => {
    const k = artKey(p) + (p.status === "passed" ? ":passed:" + p.id : "");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
