import { useEffect, useMemo, useState } from "react";
import { useUpcoming } from "../upcoming/useUpcoming";
import { useDocsQuery } from "~/data/useDocs";
import { currentPick, dailyPicks } from "./recs/daily";
import { useCards } from "~/features/cards/api";
import { usePrices } from "~/features/cards/prices";
import { useCollections } from "~/features/cards/useCollections";
import { useCatalog } from "~/features/catalog/catalog";
import { today } from "~/lib/format";
import { useStore } from "~/lib/store";
import { WILDCARDS, withSyncedPrice, type PickCard } from "./picks";
import { depthOf, depthStore, depthToday } from "./recs/depth";
import { keptToday, shownStore } from "./recs/shown";
import { useArtIndex, useWarmedArt } from "./recs/useArtIndex";
import { artWarmup, offThemePicks, refillPicks, type RefillInput } from "./refill";

/** Taste, feedback and exposure are read-only until an editor acts. */
export function usePicks(): { picks: PickCard[]; loaded: boolean; refilled: boolean; day: string } {
  const docs = useDocsQuery("discover");
  const prices = usePrices();
  const catalog = useCatalog();
  const { cards, failed: cardsFailed } = useCards();
  const { collections, loaded: listLoaded } = useCollections();
  const [day, setDay] = useState(today);
  const { feed } = useUpcoming();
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
  const shown = useStore(shownStore);
  const recent = useMemo(() => new Set(shown.day === day ? shown.yesterday : shown.seen), [shown, day]);
  const keep = keptToday(shown, day);
  const tabDepth = depthToday(useStore(depthStore), day);
  const saved = useMemo(
    () =>
      (docs.data ?? []).flatMap((d) => {
        const p = currentPick(d.id, d.data, catalog.data);
        return p ? withSyncedPrice(p, prices.data) : [];
      }),
    [docs.data, prices.data, catalog.data],
  );
  const input = useMemo(
    (): RefillInput | null =>
      catalog.data && docs.data && listLoaded
        ? {
            catalog: catalog.data,
            cards,
            picks: saved,
            collections: collections.map((c) => c.name),
            day,
            keep,
            recent,
            daily: true,
          }
        : null,
    [catalog.data, docs.data, listLoaded, cards, saved, collections, day, keep, recent],
  );
  const art = useWarmedArt(useArtIndex(), input, artWarmup);
  const depth = useMemo(
    () => new Map([WILDCARDS, ...collections.map((c) => c.name)].map((c) => [c, depthOf(tabDepth, c)])),
    [collections, tabDepth],
  );
  const refill = useMemo(() => (input ? refillPicks({ ...input, art, depth }) : []), [input, art, depth]);
  const out = useMemo(() => (input ? offThemePicks({ ...input, art }) : null), [input, art]);
  const picks = useMemo(
    () =>
      input
        ? dailyPicks(
            { ...input, art, picks: saved.filter((p) => !out?.hidden.has(p.id)) },
            refill,
            feed,
            shown.day === day ? (shown.order ?? []) : [],
            depth,
          )
        : saved,
    [input, art, saved, out, refill, feed, shown, day, depth],
  );
  return {
    picks,
    loaded: docs.data !== undefined && !catalog.isPending && (listLoaded || cardsFailed),
    // Refill picks were worked out from the whole list, not an empty one still loading.
    refilled: input !== null,
    day,
  };
}
