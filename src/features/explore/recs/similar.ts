import { type Catalog, artistOf, setOf, cleanCatalogName } from "~/features/catalog/catalog";
import { type ArtIndex, rowOf, similarity } from "./art";
import { basePid, illustration, printings } from "./illustrations";
import { gems } from "../gems/catalog";
import { catalogLiveCard } from "../live";
import type { LiveCard } from "../tcgdex";

export function exact(cat: Catalog, id: string) {
  if (id.startsWith("gem:")) return gems.find((g) => g.id === id);
  const c = cat.byPid.get(Number(id.slice(4)));
  return c ? catalogLiveCard(cat, c) : undefined;
}
export function related(
  cat: Catalog,
  index: ArtIndex | null,
  seed: Pick<LiveCard, "name" | "illustrator" | "id">,
) {
  const group = printings(seed.id);
  const source = index
    ? group.map((id) => rowOf(index, basePid(Number(id.slice(4))))).find((i) => i >= 0)
    : undefined;
  const seedName = cleanCatalogName(seed.name);
  const seedArtist = seed.illustrator;
  const matches: { id: string; score: number; why: string; artist: string; name: string; era: string }[] = [];
  for (const c of cat.cards) {
    const id = "cat:" + String(c.pid);
    if (group.includes(id)) continue;
    const artist = artistOf(cat, c);
    const name = cleanCatalogName(c.name);
    const row = index && source !== undefined ? rowOf(index, c.pid) : -1;
    const sim = index && row >= 0 && source !== undefined ? similarity(index, source, row) : 0;
    const sameArtist = artist && artist === seedArtist;
    if (sim < 0.42 && !sameArtist && name !== seedName) continue;
    const era = setOf(cat, c).date.slice(0, 4);
    matches.push({
      id,
      artist,
      name,
      era,
      score: sim >= 0.42 ? 2 + sim : sameArtist ? 1 : 0.5,
      why: sim >= 0.42 ? "Similar art" : sameArtist ? "Same artist" : "Same Pokémon",
    });
  }
  for (const g of gems) {
    if (group.includes(g.id)) continue;
    if ((seedArtist && g.illustrator === seedArtist) || g.name === seedName)
      matches.push({
        id: g.id,
        artist: g.illustrator,
        name: g.name,
        era: g.gem.date.slice(0, 4),
        score: g.illustrator === seedArtist && seedArtist ? 1 : 0.5,
        why: g.illustrator === seedArtist && seedArtist ? "Same artist" : "Same Pokémon",
      });
  }
  const seen = new Set(group.map(illustration));
  const names = new Set([seedName]),
    artists = new Set([seedArtist]),
    years = new Set<string>();
  const out: { card: LiveCard; why: string }[] = [];
  // Pick diverse neighbours first. Fill sparse profiles from the closest remaining matches.
  matches.sort((a, b) => b.score - a.score);
  for (const pass of [0, 1, 2]) {
    for (const m of matches) {
      if (
        seen.has(illustration(m.id)) ||
        (pass === 0 && (artists.has(m.artist) || years.has(m.era))) ||
        (pass < 2 && names.has(m.name))
      )
        continue;
      const card = exact(cat, m.id);
      if (!card) continue;
      seen.add(illustration(m.id));
      names.add(m.name);
      artists.add(m.artist);
      years.add(m.era);
      out.push({ card, why: m.why });
      if (out.length === 12) return out;
    }
  }
  return out;
}
