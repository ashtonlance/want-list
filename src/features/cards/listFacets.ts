import { artistOf, rarityOf, type Catalog } from "~/features/catalog/catalog";
import { fullArtCards } from "~/features/catalog/rarity";
import { nameKey } from "~/features/catalog/names";
import type { GemCard } from "~/features/explore/gems/catalog";
import { gemKey, type parseGuide } from "~/features/explore/gems/prices";
import { isGot, pidOf, priceOf } from "./pricing";
import { valueEach } from "./owned";
import { exactCatalogRow } from "./printingMatches";
import type { Card, Lang } from "./types";

export interface Facets {
  min: string;
  max: string;
  missing: boolean;
  language: Lang | "any";
  set: string;
  artist: string;
  rarity: string;
  fullArt: boolean;
  priority: boolean;
  copies: boolean;
}
export const clearFacets: Facets = {
  min: "",
  max: "",
  missing: false,
  language: "any",
  set: "",
  artist: "",
  rarity: "",
  fullArt: false,
  priority: false,
  copies: false,
};
export const priceActive = (f: Facets) => Boolean(f.min.trim() || f.max.trim() || f.missing);
export const facetCount = (f: Facets) =>
  [priceActive(f), f.language !== "any", f.set, f.artist, f.rarity, f.fullArt, f.priority, f.copies].filter(
    Boolean,
  ).length;

// Accept the decimal key from either mobile keyboard. Compare the cents shown on screen.
function bound(raw: string) {
  const s = raw.trim().replace(",", ".");
  if (!s) return null;
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(s)) return NaN;
  const cents = Math.round(Number(s) * 100);
  return Number.isSafeInteger(cents) ? cents : NaN;
}
export function priceBounds(f: Facets) {
  const min = bound(f.min),
    max = bound(f.max);
  const error =
    Number.isNaN(min) || Number.isNaN(max)
      ? "Use positive amounts or zero, with up to two decimals."
      : min != null && max != null && min > max
        ? "Minimum can’t exceed maximum."
        : "";
  return { min, max, error };
}
type Guide = ReturnType<typeof parseGuide>;
// Match formatMoney even at half-cent boundaries such as 1.005.
function centsOf(usd: number) {
  if (!Number.isFinite(usd) || usd < 0) return null;
  if (usd < 0.005) return 0;
  const cents = Math.round(Number(String(usd) + "e2"));
  return Number.isSafeInteger(cents) ? cents : null;
}
export function listCents(c: Card, guide?: Guide) {
  const usd = isGot(c) ? valueEach(c) : priceOf(c);
  if (usd != null) return centsOf(usd);
  if (c.lang !== "CN" || !guide?.fx) return null;
  const key = gemKey(c);
  const average = key && guide.items[key]?.average;
  return average ? centsOf(average * guide.fx.usdPerEur) : null;
}

interface Printing {
  artist: string;
  rarity: string;
  fullArt: boolean;
}
export type Printings = ReadonlyMap<Card, Printing>;
export function printingInfo(
  cards: readonly Card[],
  cat?: Catalog,
  gems?: ReadonlyMap<string, GemCard>,
  checkArt = false,
): Printings {
  const out = new Map<Card, Printing>();
  const art = checkArt && cat ? fullArtCards(cat) : null;
  for (const c of cards) {
    if (c.lang === "CN") {
      const g = gems?.get(gemKey(c) ?? "");
      if (g) out.set(c, { artist: g.illustrator, rarity: g.rarity, fullArt: g.gem.finish === "Full art" });
    } else if (cat) {
      const id = pidOf(c);
      const row = id ? cat.byPid.get(id) : exactCatalogRow(cat, c);
      if (row && cat.sets[row.set]?.jp === (c.lang === "JP"))
        out.set(c, { artist: artistOf(cat, row), rarity: rarityOf(cat, row), fullArt: !!art?.has(row) });
    }
  }
  return out;
}
export function filterList(
  cards: readonly Card[],
  f: Facets,
  prints?: Printings,
  prices?: ReadonlyMap<Card, number | null>,
) {
  if (!facetCount(f)) return cards.slice();
  const { min, max, error } = priceBounds(f);
  const artist = nameKey(f.artist),
    rarity = nameKey(f.rarity);
  const usePrice = priceActive(f);
  return cards.filter((c) => {
    if (
      (f.priority && !c.priority) ||
      (f.language !== "any" && c.lang !== f.language) ||
      (f.set && c.set !== f.set) ||
      (f.copies && (!isGot(c) || (c.owned?.qty ?? 1) < 2))
    )
      return false;
    if (usePrice) {
      const cents = prices ? prices.get(c) : listCents(c);
      if (
        error ||
        (f.missing
          ? cents != null
          : cents == null || (min != null && cents < min) || (max != null && cents > max))
      )
        return false;
    }
    const p = prints?.get(c);
    return (
      (!artist || nameKey(p?.artist ?? "") === artist) &&
      (!rarity || nameKey(p?.rarity ?? "") === rarity) &&
      (!f.fullArt || !!p?.fullArt)
    );
  });
}
