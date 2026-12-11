import { isGot, pidOf } from "~/features/cards/pricing";
import type { Card } from "~/features/cards/types";
import { cleanCatalogName, setOf, type Catalog } from "~/features/catalog/catalog";
import { feedRows } from "~/features/catalog/feed";
import { normalNumber } from "~/features/catalog/match";
import { sameName } from "~/features/catalog/names";

/** Every credited printing, independent of the current Browse filters and language. */
export function artistRows(cat: Catalog, name: string) {
  const artist = cat.artists.findIndex((a) => sameName(a, name));
  if (artist < 0) return [];
  return feedRows(cat, { lang: "both", sort: "new", cap: 0 }).filter((i) => cat.cards[i]?.artist === artist);
}

const key = (name: string, set: string, number: string, jp: boolean) =>
  JSON.stringify([cleanCatalogName(name).toLowerCase(), set.toLowerCase(), normalNumber(number), jp]);

/** Prefer product IDs. For manual entries, only mark an unambiguous printing. */
export function galleryCards(cat: Catalog, rows: readonly number[], cards: readonly Card[]) {
  const products = new Map<string, number | null>();
  for (const i of rows) {
    const row = cat.cards[i];
    if (!row) continue;
    const set = setOf(cat, row);
    const k = key(row.name, set.name, row.number, set.jp);
    products.set(k, products.has(k) ? null : row.pid);
  }
  const marks = new Map<number, Card>();
  for (const card of cards) {
    const pid = pidOf(card) ?? products.get(key(card.name, card.set, card.number, card.lang === "JP"));
    if (pid && (!marks.has(pid) || isGot(card))) marks.set(pid, card);
  }
  const owned: number[] = [];
  const wanted: number[] = [];
  for (const i of rows) {
    const row = cat.cards[i];
    const card = row && marks.get(row.pid);
    if (card) (isGot(card) ? owned : wanted).push(i);
  }
  return { all: rows, owned, wanted, marks };
}
