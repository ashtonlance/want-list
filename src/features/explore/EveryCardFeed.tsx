import { Empty } from "~/components/ui/empty";
import { useCallback, useMemo, useRef, useState } from "react";
import { useOverlayNav } from "~/app/overlayNav";
import { useAuth } from "~/features/auth/AuthProvider";
import { useCards } from "~/features/cards/api";
import { useAddCards } from "~/features/cards/create";
import type { Card } from "~/features/cards/types";
import { isGot } from "~/features/cards/pricing";
import type { Catalog } from "~/features/catalog/catalog";
import { combineFeed, type ExploreRow, type UpcomingRow } from "~/features/upcoming/model";
import { CardImage } from "~/ui/CardImage";
import { Sheet, SheetHead } from "~/ui/Sheet";
import type { FeedLang, FeedSort } from "~/features/catalog/feed";
import { formatDate, formatMoney } from "~/lib/format";
import { usePhotoFeed } from "~/ui/Lightbox";
import { VirtualGrid } from "~/ui/VirtualGrid";
import { catalogLightbox, listMark } from "./display";
import { useEnterAnimation } from "~/lib/motion";
import { useScrollRestoration } from "~/lib/scroll";
import { AddedMark, ExCard, PriceTag, QuickWant } from "./ExCard";
import { catalogLiveCard } from "./live";
import { listLookup } from "./onList";
import { useQuickAddTo } from "./quickAdd";

interface FeedProps {
  cat: Catalog;
  /** Indexes into `cat.cards`, already filtered and sorted. */
  rows: readonly number[];
  lang: FeedLang;
  /** Names this exact feed (language, order, filters), so a position is only restored in the same feed. */
  scrollKey: string;
  /** The search these rows answer, or "" for every card. */
  q?: string;
  /** True when look, rarity, price or era filters narrow the feed. */
  filtered?: boolean;
  upcoming?: readonly UpcomingRow[];
  sort?: FeedSort;
  artistMarks?: ReadonlyMap<number, Card>;
}

/**
 * "Every card", or a search of it: the daily catalog, every row of it scrollable at once. Only the
 * rows near the screen are drawn (ui/VirtualGrid), so tens of thousands of cards scroll like a screenful.
 */
const NO_PREVIEWS: readonly UpcomingRow[] = [];

export function EveryCardFeed({
  cat,
  rows,
  lang,
  scrollKey,
  artistMarks,
  q = "",
  filtered = false,
  upcoming = NO_PREVIEWS,
  sort = "new",
}: FeedProps) {
  useScrollRestoration(scrollKey, true);
  // New filters or sort: the feed fades in afresh.
  const grid = useRef<HTMLDivElement>(null);
  const feedRows = useMemo(() => combineFeed(cat, rows, upcoming, sort), [cat, rows, upcoming, sort]);
  const [selected, setSelected] = useState<UpcomingRow | null>(null);
  useEnterAnimation(grid, feedRows);

  const { cards } = useCards();
  const onList = useMemo(
    () =>
      artistMarks
        ? (d: { pid: number | null }) => (d.pid ? (artistMarks.get(d.pid) ?? null) : null)
        : listLookup(cards),
    [cards, artistMarks],
  );
  const { canWrite } = useAuth();
  const addTo = useQuickAddTo();
  const { fromLive } = useAddCards();
  const { open } = useOverlayNav();
  const total = feedRows.length;
  const toPhoto = useCallback(
    (i: ExploreRow) => {
      if (typeof i !== "number") return null;
      const row = cat.cards[i];
      if (!row) return null;
      const d = catalogLiveCard(cat, row);
      if (!d.img) return null;
      const want = canWrite ? { coll: addTo, run: () => fromLive(d, "want", addTo) } : null;
      const item = catalogLightbox(d, d.img, listMark(onList(d)), want);
      return { ...item, onDetails: () => open({ live: d.id }) };
    },
    [cat, onList, canWrite, fromLive, addTo, open],
  );
  const photoOf = usePhotoFeed(feedRows, toPhoto);

  const tile = useCallback(
    (i: ExploreRow, at: number) => {
      if (typeof i !== "number")
        return (
          <ExCard
            key={i.id}
            sr={i.id}
            label={`${i.name}, ${i.set}, Unofficial${i.artworkPrint ? ", Japanese artwork" : ""}`}
            img={i.image || null}
            name={i.name}
            meta={i.set + (i.number ? " · #" + i.number : "")}
            privateImageRequest
            badge="Unofficial"
            line={<span className="ex-meta">{i.artworkPrint ? "Japanese artwork" : "Upcoming · No price"}</span>}
            onOpen={() => setSelected(i)}
          />
        );
      const row = cat.cards[i];
      if (!row) return null;
      const d = catalogLiveCard(cat, row);
      const have = onList(d);
      const mark = artistMarks && have ? (isGot(have) ? "Owned" : "Wanted") : "";
      return (
        <ExCard
          key={d.id}
          sr={d.id}
          label={`${d.name}, ${d.set}${mark ? `, ${mark}` : ""}${d.market ? `, ${formatMoney(d.market)}` : ""}`}
          img={d.img}
          name={d.name}
          meta={`${d.set} · #${d.number}`}
          badge={d.jp && lang !== "jp" ? "JP" : undefined}
          onOpen={() => open({ live: d.id }, d.id)}
          onPhoto={photoOf(at)}
          line={
            <>
              <PriceTag market={d.market} />
              {mark ? (
                <span
                  className={
                    mark === "Owned"
                      ? "text-xs font-semibold text-foreground"
                      : "text-xs font-semibold text-muted-foreground"
                  }
                >
                  {mark === "Owned" ? "✓ Owned" : "♡ Wanted"}
                </span>
              ) : have ? (
                <AddedMark have={isGot(have)} />
              ) : canWrite ? (
                <QuickWant name={d.name} coll={addTo} onWant={() => fromLive(d, "want", addTo)} />
              ) : null}
            </>
          }
        />
      );
    },
    [cat, onList, artistMarks, lang, open, photoOf, canWrite, addTo, fromLive],
  );

  return (
    <>
      {total ? (
        <VirtualGrid
          ref={grid}
          className="ex-grid"
          items={feedRows}
          renderItem={tile}
          scrollKey={scrollKey}
        />
      ) : (
        <Empty>
          {q
            ? `No ${lang === "en" ? "English " : lang === "jp" ? "Japanese " : ""}cards match “${q}”.${filtered ? ` Try clearing filters${lang === "both" ? "" : " or another language"} under Filter and sort.` : lang === "both" ? "" : " Try another language under Filter and sort."}`
            : "No cards match these filters."}
        </Empty>
      )}
      {selected ? (
        <Sheet label="Unofficial card" onClose={() => setSelected(null)}>
          <SheetHead title={selected.name} />
          <p>
            {selected.set}
            {selected.number ? " · #" + selected.number : ""}
          </p>
          <p className="hint">Unofficial preview. Details may change before release.</p>
          {selected.artworkPrint ? (
            <p className="hint">
              Pictured: Japanese {selected.artworkPrint.set} #{selected.artworkPrint.number}. The English printing is not shown.
            </p>
          ) : null}
          {selected.image ? (
            <div className="pd-img">
              <CardImage src={selected.image} name={selected.name} referrerPolicy="no-referrer" />
            </div>
          ) : null}
          {selected.source ? (
            <p>
              <a href={selected.source} target="_blank" rel="noopener noreferrer">
                View source
              </a>
            </p>
          ) : null}
        </Sheet>
      ) : null}
      {total ? <p className="hint lv-foot">That&apos;s all {total.toLocaleString()} cards.</p> : null}
      <p className="hint">
        {artistMarks
          ? "English and Japanese cards with artist credits from TCGdex."
          : "Every English and Japanese card from TCGplayer's catalog, refreshed daily."}{" "}
        Prices are TCGplayer market before shipping, as of {formatDate(cat.asOf)}.
      </p>
    </>
  );
}
