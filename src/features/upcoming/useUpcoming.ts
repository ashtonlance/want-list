import { useMemo } from "react";
import { useDocsQuery } from "~/data/useDocs";
import { useCatalog } from "~/features/catalog/catalog";
import { hasMatchingPreviewImage, parseUpcoming } from "./model";
import { publishedPreviews } from "./previews";

// Layout metadata is already a public-read, editor-write feed with live invalidation.
// The reserved "meta:" namespace keeps records out of binder and recommendation lists.
export function useUpcoming() {
  const catalog = useCatalog();
  const query = useDocsQuery("layouts");
  const cards = useMemo(() => parseUpcoming(query.data ?? []), [query.data]);
  const feed = useMemo(() => {
    if (!catalog.data) return [];
    const all = new Map(publishedPreviews.map((c) => [c.id, c]));
    for (const card of cards) all.set(card.id, card);
    return [...all.values()].filter((row) => hasMatchingPreviewImage(row, catalog.data));
  }, [cards, catalog.data]);
  return {
    cards,
    feed,
    loading: query.isPending || catalog.isPending,
    failed: query.isError || catalog.isError,
  };
}
