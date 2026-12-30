import { useMemo } from "react";
import { useCatalog, type Catalog } from "~/features/catalog/catalog";
import { needsArtCatalog } from "./printingMatches";
import type { Card } from "./types";

/** Share the existing query. Linked lists and Gem-only lists need no extra fetch. */
export function usePrintingCatalog(cards: readonly Card[] | null, supplied?: Catalog) {
  const needed = useMemo(() => !supplied && !!cards && cards.some(needsArtCatalog), [cards, supplied]);
  const { data } = useCatalog(needed);
  return supplied ?? data;
}
