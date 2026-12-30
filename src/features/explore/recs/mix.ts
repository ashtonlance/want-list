import type { Card } from "~/features/cards/types";
import type { PickCard } from "../picks";

import { savedArtwork } from "~/features/cards/printingMatches";
import type { Catalog } from "~/features/catalog/catalog";
import { titleIntent } from "./title";

export function printingFocus(coll: string, cat: Catalog) {
  const intent = titleIntent(coll, cat);
  return !!(
    intent.lang ||
    intent.set ||
    intent.rarity ||
    /\b(?:variants?|printings?|versions?|reprints?|all languages|master set|finishes|foils?|reverse holo|master ball|pok[eé] ball)\b/iu.test(
      coll,
    )
  );
}

// Stable partition after saved order. Also runs against the latest list
// during worker refresh so stale pins cannot win over unseen illustrations.
export function newArtFirst(picks: PickCard[], cards: readonly Card[], catalog?: Catalog) {
  const fresh: PickCard[] = [],
    familiar: PickCard[] = [];
  for (const p of picks) {
    (savedArtwork(cards, p.gemCard ?? p.tcgProduct, catalog) ? familiar : fresh).push(p);
  }
  return familiar.length ? fresh.concat(familiar) : picks;
}
export const DAILY_OPEN = 12;

// Only the mixed recommendation view has a discovery budget. Keep the
// complete ranked pool for explicit searches, language filters and history.
export function chineseFocus(cards: readonly Card[]) {
  return cards.length >= 3 && cards.filter((c) => c.lang === "CN").length / cards.length >= 0.6;
}
export function mixedPage(picks: PickCard[], focused: boolean) {
  if (focused) return picks;
  const out: PickCard[] = [];
  let last = -6;
  for (const p of picks) {
    if (p.lang === "CN") {
      if (out.length - last < 6) continue;
      last = out.length;
    }
    out.push(p);
  }
  return out;
}
