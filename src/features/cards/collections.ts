import { isGot, priceOf } from "./pricing";
import type { Card, CardPatch } from "./types";

export interface CollectionSummary {
  name: string;
  total: number;
  got: number;
  /** What the cards still wanted cost, at today's prices. */
  cost: number;
  priced: number;
}

const alphabetical = new Intl.Collator("en", { sensitivity: "base", numeric: true });
export const compareCollectionNames = (a: string, b: string) =>
  alphabetical.compare(a, b) || a.localeCompare(b);

/** Every collection A–Z, including empty saved collections and names found on cards. */
export function allCollections(cards: readonly Card[], saved: readonly string[] = []): CollectionSummary[] {
  const m = new Map<string, CollectionSummary>();
  for (const name of saved) m.set(name, { name, total: 0, got: 0, cost: 0, priced: 0 });
  for (const c of cards) {
    for (const name of c.collections) {
      const v = m.get(name) ?? { name, total: 0, got: 0, cost: 0, priced: 0 };
      v.total++;
      if (isGot(c)) v.got++;
      else {
        const amount = priceOf(c);
        if (amount != null && amount > 0) {
          v.cost += amount;
          v.priced++;
        }
      }
      m.set(name, v);
    }
  }
  return [...m.values()].sort((a, b) => compareCollectionNames(a.name, b.name));
}

/** A collection's cards in binder order. */
export function collectionCards(cards: readonly Card[], name: string): Card[] {
  const big = 1e9;
  return cards
    .filter((c) => c.collections.includes(name))
    .sort(
      (a, b) =>
        (a.slots[name] ?? big) - (b.slots[name] ?? big) ||
        a.addedAt.localeCompare(b.addedAt) ||
        (a.order ?? 0) - (b.order ?? 0),
    );
}

/** Puts a card at the end of a collection. */
export function addToCollection(c: Card, name: string, slot: number): CardPatch {
  return { collections: [...c.collections, name], slots: { ...c.slots, [name]: slot } };
}

const withoutKey = (slots: Record<string, number>, name: string): Record<string, number> =>
  Object.fromEntries(Object.entries(slots).filter(([k]) => k !== name));

export function removeFromCollection(c: Card, name: string): CardPatch {
  return { collections: c.collections.filter((n) => n !== name), slots: withoutKey(c.slots, name) };
}

export function renameInCard(c: Card, from: string, to: string): CardPatch {
  const slot = c.slots[from];
  const slots = slot === undefined ? { ...c.slots } : { ...withoutKey(c.slots, from), [to]: slot };
  return { collections: [...new Set(c.collections.map((n) => (n === from ? to : n)))], slots };
}

/** Patches that swap two neighbouring cards in a collection and renumber the rest to match. */
export function moveInCollection(
  ordered: readonly Card[],
  name: string,
  i: number,
  dir: -1 | 1,
): [Card, CardPatch][] {
  const j = i + dir;
  if (j < 0 || j >= ordered.length) return [];
  const order = ordered.slice();
  const a = order[i];
  const b = order[j];
  if (!a || !b) return [];
  order[i] = b;
  order[j] = a;
  const out: [Card, CardPatch][] = [];
  order.forEach((c, idx) => {
    if (c.slots[name] !== idx) out.push([c, { slots: { ...c.slots, [name]: idx } }]);
  });
  return out;
}

/** Set names used on the list, for suggestions and quick-add matching. */
export const knownSets = (cards: readonly Card[]): string[] =>
  [...new Set(cards.map((c) => c.set).filter(Boolean))].sort((a, b) => a.localeCompare(b));
