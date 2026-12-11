import { isGot, pidOf } from "~/features/cards/pricing";
import type { Card } from "~/features/cards/types";
import { cleanCatalogName, setOf, type Catalog } from "~/features/catalog/catalog";
import { numberSortKey } from "~/lib/format";
import { sanitizedDates } from "~/features/catalog/feed";
import { normalNumber } from "~/features/catalog/match";
import { sameName } from "~/features/catalog/names";

/** Every credited printing, independent of the current Browse filters and language. */
export function artistRows(cat: Catalog, name: string) {
  const artist = cat.artists.findIndex((a) => sameName(a, name));
  if (artist < 0) return [];
  // A gallery can be the first visit to Explore. Sort only the matching
  // printings instead of ranking every card just to discard most of them.
  const dates = sanitizedDates(cat);
  const rows: { index: number; set: number; date: string; number: number }[] = [];
  cat.cards.forEach((card, index) => {
    if (card.artist === artist) {
      rows.push({ index, set: card.set, date: dates[card.set] ?? "", number: numberSortKey(card.number) });
    }
  });
  rows.sort((a, b) => b.date.localeCompare(a.date) || a.set - b.set || b.number - a.number);
  return rows.map((row) => row.index);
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
