import type { Catalog, CatalogCard } from "~/features/catalog/catalog";
import type { VisualRead } from "./engine/visual";
import type { ScanResult } from "./single";

const faceName = (c: CatalogCard) => c.name.split(/ - | \(/)[0] ?? c.name;

// A face identifies the artwork much more reliably than the finish. Include the
// other printings even when their own thumbnails are missing from the index.
export function rankVisual(cat: Catalog, read: VisualRead): ScanResult | null {
  if (read.empty) return { conf: "empty", alts: [], hint: "" };
  const hits = read.hits.filter((h) => cat.byPid.has(h.pid));
  const [first, second] = hits;
  if (!first || first.score < 0.7) return null;
  const best = cat.byPid.get(first.pid);
  if (!best) return null;
  const alts: CatalogCard[] = [best];
  const add = (card: CatalogCard | undefined) => {
    if (card && !alts.includes(card) && alts.length < 6) alts.push(card);
  };
  // Keep room for other languages and reprints when multiple sets share an image.
  for (const hit of hits.slice(1, 3)) if (first.score - hit.score < 0.07) add(cat.byPid.get(hit.pid));
  const name = faceName(best);
  if (best.number)
    for (const card of cat.cards) {
      if (card.set === best.set && card.number === best.number && faceName(card) === name) add(card);
    }
  const sure = first.score >= 0.96 && first.score - (second?.score ?? 0) >= 0.09 && alts.length === 1;
  if (!sure)
    for (const hit of hits) {
      const candidate = cat.byPid.get(hit.pid);
      if (
        first.score - hit.score < 0.07 ||
        (candidate?.name === best.name && hit.score >= first.score - 0.14)
      )
        add(candidate);
    }
  return { conf: sure ? "high" : "medium", alts, hint: name };
}
