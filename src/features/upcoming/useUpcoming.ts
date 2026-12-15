import { useMemo } from "react";
import { useDocsQuery } from "~/data/useDocs";
import { parseUpcoming } from "./model";
import { publishedPreviews } from "./previews";

// Layout metadata is already a public-read, editor-write feed with live invalidation.
// The reserved "meta:" namespace keeps records out of binder and recommendation lists.
export function useUpcoming() {
  const query = useDocsQuery("layouts");
  const cards = useMemo(() => parseUpcoming(query.data ?? []), [query.data]);
  const feed = useMemo(() => {
    const all = new Map(publishedPreviews.map((c) => [c.id, c]));
    for (const card of cards) all.set(card.id, card);
    return [...all.values()];
  }, [cards]);
  return { cards, feed, loading: query.isPending, failed: query.isError };
}
