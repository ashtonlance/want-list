import { type Catalog, artistOf, cleanCatalogName } from "~/features/catalog/catalog";
import { fullArtCards } from "~/features/catalog/rarity";
import { type ArtIndex } from "./art";
import { illustration } from "./illustrations";
import { gems } from "../gems/catalog";
import { catalogLiveCard } from "../live";
import type { LiveCard } from "../tcgdex";
import { likeness, vectorFor, type Vector } from "./visual";
import { speciesOf } from "./features";

const gemById = new Map(gems.map((g) => [g.id, g]));
export function exact(cat: Catalog, id: string) {
  if (id.startsWith("gem:")) return gemById.get(id);
  if (!/^cat:\d+$/.test(id)) return;
  const c = cat.byPid.get(Number(id.slice(4)));
  return c ? catalogLiveCard(cat, c) : undefined;
}

interface Candidate {
  id: string;
  artist: string;
  name: string;
  score: number;
  why: string;
  full: boolean;
}
// In the 48-axis artwork space, lower scores in the top twelve were often
// unrelated (e.g. tools and energy for Minior). Never fill a visual slot by quota.
const MIN_SIMILARITY = 0.55;
export function related(
  cat: Catalog,
  index: ArtIndex | null,
  seed: Pick<LiveCard, "name" | "illustrator" | "id">,
) {
  const source = index ? vectorFor(index, seed.id) : null;
  const group = illustration(seed.id);
  const art = fullArtCards(cat);
  const label = cleanCatalogName(seed.name);
  const names = new Set(speciesOf(seed.name));
  const prior = new Map<string, Vector[]>();
  const remember = (name: string, v: Vector) => {
    // Treat ungrouped foil/stamp titles as the same subject when suppressing
    // near-duplicate neighbors. This never changes Compare or printing identity.
    const sp = speciesOf(name.replace(/\s+(?:\(|- \d).*/, ""))[0] ?? name;
    const examples = prior.get(sp) ?? [];
    if (examples.some((other) => likeness(other, v) > (other === source ? 0.92 : 0.85))) return false;
    examples.push(v);
    prior.set(sp, examples);
    return true;
  };
  if (source) remember(seed.name, source);
  const visual: Candidate[] = [],
    metadata: Candidate[] = [];
  function consider(id: string, name: string, artist: string, full: boolean) {
    if (illustration(id) === group) return;
    const v = index && source ? vectorFor(index, id) : undefined;
    const score = v && source ? likeness(source, v) : 0;
    if (score >= MIN_SIMILARITY) {
      visual.push({ id, name, artist, score, full, why: "Similar art" });
      return;
    }
    const sameArtist = !!artist && artist === seed.illustrator;
    const sameName = label === cleanCatalogName(name);
    if (!sameArtist && !sameName) return;
    metadata.push({
      id,
      name,
      artist,
      score: (sameArtist ? 1.5 : 0) + (sameName ? 1 : 0) + (full ? 0.3 : 0) + score * 0.1,
      full,
      why: sameArtist ? "Same artist" : "Same name",
    });
  }
  for (const c of cat.cards) consider("cat:" + String(c.pid), c.name, artistOf(cat, c), art.has(c));
  for (const g of gems) consider(g.id, g.name, g.illustrator, g.gem.finish === "Full art");
  const seen = new Set<string>(),
    artists = new Set<string>();
  const out: { card: LiveCard; why: string }[] = [];
  function add(m: Candidate) {
    const key = illustration(m.id);
    if (seen.has(key)) return;
    seen.add(key);
    const card = exact(cat, m.id);
    if (!card) return;
    const v = index ? vectorFor(index, m.id) : undefined;
    if (v && !remember(m.name, v)) return;
    artists.add(m.artist);
    for (const sp of speciesOf(m.name)) names.add(sp);
    out.push({ card, why: m.why });
  }
  // Always lead with the nearest artwork. Within a narrow band, favor
  // illustrations and reduce repeated motifs. Metadata never enters this pass.
  visual.sort((a, b) => b.score - a.score);
  while (visual.length && out.length < 12) {
    const first = visual.find((m) => !seen.has(illustration(m.id)));
    if (!first) break;
    let best = first,
      top = -Infinity;
    for (const m of visual) {
      if (m.score < first.score - 0.032) break;
      if (seen.has(illustration(m.id))) continue;
      const score =
        m.score +
        (m.full ? 0.018 : 0) -
        (m.artist && artists.has(m.artist) ? 0.006 : 0) -
        (speciesOf(m.name).some((n) => names.has(n)) ? 0.008 : 0);
      if (score > top) {
        top = score;
        best = m;
      }
      if (!out.length) break;
    }
    add(best);
  }
  for (const m of metadata.sort((a, b) => b.score - a.score)) {
    if (out.length >= 12) break;
    add(m);
  }
  return out;
}
