import { useEffect, useMemo, useState } from "react";
import { useUpcoming } from "../upcoming/useUpcoming";
import { useDocsQuery } from "~/data/useDocs";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { runJob, snapshot } from "./recs/background";
import { currentPick } from "./recs/identity";
import { useCards } from "~/features/cards/api";
import { usePrices } from "~/features/cards/prices";
import { useCollections } from "~/features/cards/useCollections";
import { useCatalog } from "~/features/catalog/catalog";
import { today } from "~/lib/format";
import { useStore } from "~/lib/store";
import { WILDCARDS, withSyncedPrice, type PickCard } from "./picks";
import { depthOf, depthStore, depthToday } from "./recs/depth";
import { keptToday, shownStore, FEED_VERSION } from "./recs/shown";
import { useArtIndex } from "./recs/useArtIndex";

/** Taste, feedback and exposure are read-only until an editor acts. */
export function usePicks(): { picks: PickCard[]; loaded: boolean; refilled: boolean; day: string } {
  const docs = useDocsQuery("discover");
  const prices = usePrices();
  const catalog = useCatalog();
  const { cards, failed: cardsFailed } = useCards();
  const { collections, loaded: listLoaded } = useCollections();
  const [day, setDay] = useState(today);
  const { feed } = useUpcoming();
  const layouts = useDocsQuery("layouts");
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden && window.scrollY < 40 && !document.querySelector(".pane,[role=dialog]"))
        setDay(today());
    };
    const timer = window.setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const tabDepth = depthToday(useStore(depthStore), day);
  const saved = useMemo(
    () =>
      (docs.data ?? []).flatMap((d) => {
        const p = currentPick(d.id, d.data, catalog.data);
        return p ? withSyncedPrice(p, prices.data) : [];
      }),
    [docs.data, prices.data, catalog.data],
  );
  const art = useArtIndex();
  const cat = catalog.data;
  const ready = !!cat && !!docs.data && listLoaded && art !== undefined;
  // Record exposure without feeding every scroll back into a full rerank.
  // Read pins when a meaningful input actually changes. An old job cannot
  // replace a later preference, depth, collection or day.
  const ranked = useQuery({
    queryKey: [
      "daily-feed",
      FEED_VERSION,
      day,
      snapshot(cat),
      snapshot(cards),
      snapshot(layouts.data),
      snapshot(docs.data),
      snapshot(prices.data),
      snapshot(art),
      snapshot(tabDepth),
    ],
    enabled: ready,
    staleTime: Infinity,
    gcTime: 120000,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      if (!cat) throw new Error("Missing catalog");
      const shown = shownStore.get();
      const recent = new Set(shown.day === day ? shown.yesterday : shown.seen);
      const names = collections.map((c) => c.name);
      const depth = new Map([WILDCARDS, ...names].map((c) => [c, depthOf(tabDepth, c)]));
      const answer = await runJob(
        cat,
        art ?? null,
        {
          kind: "feed",
          feed: {
            input: {
              cards,
              collections: names,
              day,
              picks: saved,
              depth,
              daily: true,
              keep: keptToday(shown, day),
              recent,
            },
            previews: feed,
            order: shown.day === day ? (shown.order ?? []) : [],
          },
        },
        signal,
      );
      if (answer.kind !== "feed") throw new Error("Unexpected results");
      return answer.results;
    },
  });
  const picks = useMemo(() => {
    if (!ranked.data) return saved;
    if (!ranked.isPlaceholderData) return ranked.data;
    const decisions = new Map(saved.map((p) => [p.id, p]));
    return ranked.data.map((p) => decisions.get(p.id) ?? p);
  }, [ranked.data, ranked.isPlaceholderData, saved]);
  return {
    picks,
    loaded:
      docs.data !== undefined &&
      !catalog.isPending &&
      (listLoaded || cardsFailed) &&
      (!cat || cardsFailed || !!ranked.data || ranked.isError),
    refilled: ready && !!ranked.data && !ranked.isPlaceholderData,
    day,
  };
}
