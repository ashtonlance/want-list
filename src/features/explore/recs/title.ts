import type { Catalog } from "~/features/catalog/catalog";
import species from "./species.json";
import { eraLabel, type CardFeatures } from "./features";
import { speciesKey, withLines } from "./taste";

// Only Pokédex names can define a species constraint. A catalog also contains
// artists, trainers, locations and items such as "Research" and "Lillie".
const names = new Map<string, string>();
for (const [english, ...aliases] of species) {
  if (!english) continue;
  for (const alias of [english, ...aliases]) names.set(alias.toLowerCase(), speciesKey(english));
}
const ambiguous = new Set([
  "ditto",
  "gloom",
  "slowpoke",
  "electrode",
  "persian",
  "muk",
  "seel",
  "hypno",
  "abra",
  "onix",
]);
export function titleSpecies(title: string, expand = true) {
  const text = title.toLowerCase().trim();
  if (/['’]s\s/.test(text)) return null;
  const parts = text.split(/\s*(?:&|,|\+|\/|\band\b)\s*/u);
  const found = new Set<string>();
  for (const phrase of parts) {
    const name = phrase
      .replace(
        /\b(?:family|line|evolutions?|collection|binder|cards|pokemon|pokémon|favorites|full art|english|japanese|chinese|en|jp|cn)\b/gu,
        "",
      )
      .trim();
    const id = names.get(name === "eeveelutions" ? "eevee" : name);
    if (!id || (ambiguous.has(id) && name !== text && !/family|line|pok[eé]mon/u.test(text))) return null;
    found.add(id);
  }
  return found.size ? (expand ? withLines(found) : found) : null;
}

const cache = new WeakMap<Catalog, Map<string, ReturnType<typeof parseTitle>>>();
export function titleIntent(coll: string, cat: Catalog) {
  let titles = cache.get(cat);
  if (!titles) cache.set(cat, (titles = new Map<string, ReturnType<typeof parseTitle>>()));
  const prior = titles.get(coll);
  if (prior) return prior;
  const signal = parseTitle(coll, cat);
  if (titles.size >= 256) titles.clear();
  titles.set(coll, signal);
  return signal;
}
function parseTitle(coll: string, cat: Catalog) {
  const title = coll.trim().toLowerCase();
  const lang = /\b(jp|japanese)\b/u.test(title)
    ? "JP"
    : /\b(cn|chinese|gem packs?)\b/u.test(title)
      ? "CN"
      : /\b(en|english)\b/u.test(title)
        ? "EN"
        : null;
  const exact = (s: string) => !!s && s.toLowerCase() === title;
  const artist = cat.artists.find(
    (a) => (exact(a) && (a === coll || a.includes(" "))) || "art by " + a.toLowerCase() === title,
  );
  const set = cat.sets.find((s) => exact(s.name))?.name;
  const rarity = cat.rarities.find(exact);
  const full = /\bfull art\b/u.test(title);
  const era = Array.from({ length: 11 }, (_, i) => i).find(
    (i) => exact(eraLabel(i)) || title === eraLabel(i).toLowerCase() + " era",
  );
  const family = artist || set || rarity ? null : titleSpecies(title);
  const explicit = !!(lang || artist || set || rarity || full || era !== undefined || family);
  function accepts(
    name: string,
    credit: string,
    release: string,
    language: string,
    tier: string,
    isFull: boolean,
  ) {
    return (
      (!lang || lang === language) &&
      (!set || set === release) &&
      (!artist || artist === credit) &&
      (!rarity || rarity === tier) &&
      (!full || isFull) &&
      (!family || family.has(speciesKey(name)))
    );
  }
  return {
    direct: family ? titleSpecies(title, false) : null,
    lang,
    artist,
    set,
    rarity,
    era,
    full,
    family,
    explicit,
    matches: (f: CardFeatures) =>
      (era === undefined || f.era === era) &&
      f.species.some((sp) =>
        accepts(sp, f.artist, cat.sets[f.c.set]?.name ?? "", f.jp ? "JP" : "EN", f.rarity, f.fullArt),
      ),
    accepts,
  };
}
