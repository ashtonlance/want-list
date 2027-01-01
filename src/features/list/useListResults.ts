import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useCatalog } from "../catalog/catalog";
import { gemKey, useGemPrices } from "../explore/gems/prices";
import { filterList, listCents, priceActive, printingInfo, type Facets } from "../cards/listFacets";
import { scopeCards, sortCards, type ListSort } from "../cards/filters";
import type { Card } from "../cards/types";
import type { ListUi } from "./state";

// The open sheet and the list use identical scope and prices. No catalog
// fetch for normal list browsing, language, set or price-only filtering.
export function useListResults(
  cards: readonly Card[],
  ui: ListUi,
  coll: string | null,
  sort: ListSort,
  q: string,
  draft?: Facets,
) {
  const f = draft ?? ui.facets;
  // Bulk add needs to include cards outside the destination.
  const scopeColl = ui.selecting && ui.bulkColl.trim() === coll ? null : coll;
  const scope = useMemo(
    () => scopeCards(cards, { status: ui.status, q, coll: scopeColl }),
    [cards, scopeColl, q, ui.status],
  );
  const hasGems = useMemo(() => scope.some((c) => c.lang === "CN" && !!gemKey(c)), [scope]);
  const nonGem = useMemo(() => scope.some((c) => c.lang !== "CN"), [scope]);
  const details = !!(f.artist || f.rarity || f.fullArt);
  const loadMeta = !!draft || details;
  const priceSort = sort === "low" || sort === "high";
  const loadPrice = !!draft || priceSort || priceActive(f);
  const cat = useCatalog(loadMeta && nonGem);
  const gems = useQuery({
    queryKey: ["list-gem-printings"],
    enabled: loadMeta && hasGems,
    staleTime: Infinity,
    queryFn: async () => {
      const { gems } = await import("../explore/gems/catalog");
      return new Map(gems.map((g) => [gemKey(g) ?? "", g]));
    },
  });
  const guide = useGemPrices(loadPrice && hasGems);
  const catalog = loadMeta && nonGem ? cat.data : undefined;
  const cn = loadMeta && hasGems ? gems.data : undefined;
  const quotes = loadPrice && hasGems ? guide.data : undefined;
  const prints = useMemo(
    () => (loadMeta ? printingInfo(scope, catalog, cn, f.fullArt) : undefined),
    [scope, catalog, cn, loadMeta, f.fullArt],
  );
  const prices = useMemo(
    () => (loadPrice ? new Map(scope.map((c) => [c, listCents(c, quotes)])) : undefined),
    [scope, loadPrice, quotes],
  );
  const rows = useMemo(() => {
    const matches = filterList(scope, f, prints, prices);
    return draft ? matches : sortCards(matches, sort, prices);
  }, [scope, f, prints, prices, draft, sort]);
  const metaLoading = (nonGem && cat.isLoading) || (hasGems && gems.isLoading);
  const loading = (details && metaLoading) || ((priceActive(f) || priceSort) && hasGems && guide.isLoading);
  const metaError =
    (nonGem && !catalog && (cat.isError || cat.isPaused)) ||
    (hasGems && !cn && (gems.isError || gems.isPaused));
  return {
    rows,
    scope,
    prints,
    loading,
    metaError,
    metaLoading,
    hasGems,
    fx: quotes?.fx,
    guidePending: guide.isLoading,
  };
}
