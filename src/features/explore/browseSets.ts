import { sameName } from "~/features/catalog/names";
import { browseSetKey, type Catalog, type CatalogSet } from "~/features/catalog/catalog";
import type { FeedLang } from "~/features/catalog/feed";
import { today } from "~/lib/format";

export interface BrowseSet extends CatalogSet {
  key: string;
  count: number;
  released: boolean;
}

const cached = new WeakMap<Catalog, { date: string; sets: ReadonlyMap<string, BrowseSet> }>();
export function browseSets(cat: Catalog): ReadonlyMap<string, BrowseSet> {
  const now = today();
  const existing = cached.get(cat);
  if (existing?.date === now) return existing.sets;
  const sets = new Map<string, BrowseSet>();
  const counts = new Uint32Array(cat.sets.length);
  for (const card of cat.cards) counts[card.set] = (counts[card.set] ?? 0) + 1;
  cat.sets.forEach((s, i) => {
    const key = browseSetKey(s.name, s.jp);
    const prior = sets.get(key);
    sets.set(key, {
      ...s,
      key,
      count: (prior?.count ?? 0) + (counts[i] ?? 0),
      released: !s.date || s.date <= now,
    });
  });
  for (const s of cat.upcoming) {
    const key = browseSetKey(s.name, s.jp);
    if (!sets.has(key) && s.date > now) sets.set(key, { ...s, key, count: 0, released: false });
  }
  const ordered = new Map(
    [...sets].sort(
      ([, a], [, b]) =>
        Number(b.released) - Number(a.released) ||
        (a.released ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)) ||
        a.name.localeCompare(b.name),
    ),
  );
  cached.set(cat, { date: now, sets: ordered });
  return ordered;
}

export const isBrowseSetKey = (key: string) => /^(en|jp):/.test(key);
export const includesLanguage = (lang: FeedLang, jp: boolean) => lang === "both" || (lang === "jp") === jp;
export const setLang = (key: string): FeedLang | undefined =>
  isBrowseSetKey(key) ? (key.startsWith("jp:") ? "jp" : "en") : undefined;

/** Preserve the old TCGdex set links, but have them land in the same catalog. */
export function legacyBrowseSet(sets: ReadonlyMap<string, BrowseSet>, legacyName: string) {
  return [...sets.values()].find((s) => !s.jp && sameName(s.name, legacyName));
}
