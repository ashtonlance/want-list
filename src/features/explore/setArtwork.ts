import type { Catalog } from "~/features/catalog/catalog";
import { browseSetKey } from "~/features/catalog/catalog";
import type { TdBrief } from "./tcgdex";

function identity(name: string, number: string) {
  const n = number
    .split("/")[0]
    ?.trim()
    .replace(/^0+(?=\d)/, "");
  return `${name.normalize("NFKC").toLowerCase().trim()}|${n?.toLowerCase() ?? ""}`;
}

/** An alternate CDN image only when both catalogs identify a single matching English card. */
export function exactSetArtwork(cat: Catalog, set: string, artwork: readonly TdBrief[]) {
  const images = new Map<number, string>();
  const cards = new Map<string, number[]>();
  const sets = cat.sets.map((s) => !s.jp && browseSetKey(s.name, s.jp) === set);
  for (const card of cat.cards) {
    if (!sets[card.set] || !card.number) continue;
    const key = identity(card.name, card.number);
    const current = cards.get(key);
    if (current) current.push(card.pid);
    else cards.set(key, [card.pid]);
  }
  const seen = new Set<string>();
  for (const row of artwork) {
    if (!row.localId) continue;
    const key = identity(row.name, row.localId);
    const ids = cards.get(key);
    const id = ids?.[0];
    if (ids?.length !== 1 || id === undefined) continue;
    if (seen.has(key)) {
      images.delete(id);
      continue;
    }
    seen.add(key);
    if (row.image?.startsWith("https://assets.tcgdex.net/en/")) images.set(id, row.image + "/low.webp");
  }
  return images;
}
