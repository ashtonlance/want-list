import { pokemonSuggestions } from "~/ui/pokemonSuggestions";
import { patchLiveUi } from "../explore/state";
import { startSelecting } from "./state";
import { useCallback, useDeferredValue, useEffect, useRef } from "react";
import { ChevronDownIcon } from "lucide-react";
import { useDesktop } from "~/lib/useMediaQuery";
import { Link } from "@tanstack/react-router";
import { Button } from "~/components/ui/button";
import { prefs } from "~/app/prefs";
import { Empty } from "~/components/ui/empty";
import { useOverlayNav } from "~/app/overlayNav";
import { useAuth } from "~/features/auth/AuthProvider";
import { SignInHint } from "~/features/auth/SignInHint";
import { useCards, useCardWrites } from "~/features/cards/api";
import { VirtualGrid } from "~/ui/VirtualGrid";
import { usePriceHistory } from "~/features/cards/history";
import { clearFacets, facetCount } from "../cards/listFacets";
import { useListResults } from "./useListResults";
import type { Card } from "~/features/cards/types";
import { useEnterAnimation } from "~/lib/motion";
import { useScrollRestoration } from "~/lib/scroll";
import { useStore } from "~/lib/store";
import { cardImageSrc } from "~/features/cards/image";
import { lightboxItem } from "~/features/cards/lightboxItem";
import { isGot } from "~/features/cards/pricing";
import { usePhotoFeed } from "~/ui/Lightbox";
import { LoadError } from "~/ui/LoadError";
import { SkeletonGrid } from "~/ui/Skeleton";
import { BulkBar } from "./BulkBar";
import { CardRow, CardTile } from "./CardItem";
import { CollectionBinder } from "./CollectionBinder";
import { CollectionHead } from "./CollectionHead";
import { CollectionTabs } from "./CollectionTabs";
import { Filters } from "./Filters";
import { Stats } from "./Stats";
import { patchListUi, toggleSelected, useListUi } from "./state";
import { useActiveCollection } from "./useActiveCollection";
import { useCollections } from "~/features/cards/useCollections";

const NO_CARDS: readonly Card[] = [];

/** Hides the tab bar while picking cards, so the selection bar has the bottom of the screen. */
function useSelectingClass(selecting: boolean): void {
  useEffect(() => {
    document.body.classList.toggle("selecting", selecting);
    return () => document.body.classList.remove("selecting");
  }, [selecting]);
}

export function ListView() {
  const { cards, loaded, failed, staleSince, retry } = useCards();
  const { canWrite } = useAuth();
  const ui = useListUi();
  const coll = useActiveCollection();
  const view = useStore(prefs.view);
  const pockets = useStore(prefs.pockets);
  const layout = useStore(prefs.layout);
  const sort = useStore(prefs.sort);
  const { open } = useOverlayNav();

  const desktop = useDesktop();
  const colls = useCollections().collections;
  const emptyCollection =
    coll && !ui.selecting && colls.some((c) => c.name === coll && !c.total) ? coll : null;
  const binder = !emptyCollection && coll !== null && view === "binder" && !ui.selecting;
  const query = useDeferredValue(ui.q);
  const { rows, loading, metaError } = useListResults(cards, ui, coll, sort, query);
  const filtered = facetCount(ui.facets) > 0;
  const summary = filtered && !binder ? rows : cards;
  useSelectingClass(ui.selecting);
  const scrollKey = `list:${coll ?? ""}:${binder ? "binder" : "list"}`;
  useScrollRestoration(scrollKey, loaded);
  // A new collection, filter, sort or layout fades the cards in rather than swapping them.
  const grid = useRef<HTMLDivElement>(null);
  useEnterAnimation(grid, `${coll ?? ""}|${ui.status}|${JSON.stringify(ui.facets)}|${sort}|${layout}`);

  const activate = useCallback(
    (c: Card) => (ui.selecting ? toggleSelected(c.id) : open({ card: c.id }, c.id)),
    [ui.selecting, open],
  );

  const { save } = useCardWrites();
  const setPriority = useCallback((card: Card, priority: boolean) => void save(card, { priority }), [save]);
  const toPhoto = useCallback(
    (c: Card) => {
      const src = cardImageSrc(c);
      if (!src) return null;
      const item = { ...lightboxItem(c, src), onDetails: () => open({ card: c.id }) };
      if (!canWrite || isGot(c)) return item;
      return {
        ...item,
        action: {
          key: c.id,
          label: "Got it",
          doneLabel: "Got it ✓",
          run: () => save(c, { status: "got" }, "Marked as got"),
        },
      };
    },
    [open, canWrite, save],
  );
  const photoOf = usePhotoFeed(binder ? NO_CARDS : rows, toPhoto);

  const Item = layout === "rows" ? CardRow : CardTile;
  const { data: history } = usePriceHistory(!binder && rows.some((c) => !isGot(c)));
  const renderCard = useCallback(
    (c: Card, index: number) => (
      <Item
        key={c.id}
        card={c}
        history={history}
        showStatus={ui.status === "all" || !!query.trim()}
        selecting={ui.selecting}
        selected={ui.selected.has(c.id)}
        onPriority={canWrite ? setPriority : undefined}
        onActivate={activate}
        onPhoto={photoOf(index)}
      />
    ),
    [Item, history, ui.status, query, ui.selecting, ui.selected, canWrite, setPriority, activate, photoOf],
  );
  let body;
  if (binder && loaded)
    body = <CollectionBinder cards={cards} coll={coll} pockets={pockets} canWrite={canWrite} />;
  else if (failed)
    body = <LoadError text="Couldn't load the list. Check your connection and try again." onRetry={retry} />;
  else if (!loaded) body = <SkeletonGrid className="list grid" count={9} />;
  else if (emptyCollection) {
    const name = pokemonSuggestions(emptyCollection).find(
      (s) => s.name.toLowerCase() === emptyCollection.toLowerCase(),
    )?.name;
    body = (
      <Empty>
        <b>{emptyCollection}</b>Start your collection
        <Button asChild variant="default">
          <Link
            to="/explore"
            search={{ q: name }}
            onClick={() => {
              if (canWrite) patchLiveUi({ addTo: emptyCollection });
            }}
          >
            {name ? "Find " + name + " cards" : "Find new cards"}
          </Link>
        </Button>
        {canWrite && cards.length ? (
          <Button
            onClick={() => {
              patchListUi({ q: "", facets: clearFacets });
              startSelecting(emptyCollection, emptyCollection);
            }}
          >
            Choose from My list
          </Button>
        ) : null}
      </Empty>
    );
  } else if (loading) body = <SkeletonGrid className="list grid" count={9} />;
  else if (!rows.length)
    body = (
      <Empty>
        {!cards.length ? (
          <>
            No cards on the list yet.
            {canWrite ? <Button onClick={() => open({ panel: "add" })}>Add a card</Button> : null}
          </>
        ) : filtered ? (
          <>
            {metaError && (ui.facets.artist || ui.facets.rarity || ui.facets.fullArt)
              ? "Printing details are unavailable."
              : "No cards match these filters."}
            <Button onClick={() => patchListUi({ facets: clearFacets })}>Clear filters</Button>
          </>
        ) : ui.q.trim() || ui.status !== "all" ? (
          <>
            No matches{ui.q.trim() ? ` for “${ui.q.trim()}”` : ""}
            {query.trim()
              ? ""
              : ui.status === "want"
                ? " in Want"
                : ui.status === "got"
                  ? " in Got"
                  : ""}. <Button onClick={() => patchListUi({ q: "", status: "all" })}>Clear filters</Button>
          </>
        ) : (
          <>No cards in this collection yet.</>
        )}{" "}
        <Button asChild>
          <Link to="/explore">Explore cards</Link>
        </Button>
      </Empty>
    );
  else if (layout === "grid" && rows.length > 80)
    body = (
      <VirtualGrid
        ref={grid}
        className="list grid"
        items={rows}
        renderItem={renderCard}
        scrollKey={scrollKey}
      />
    );
  else
    body = (
      <div className={"list " + layout} ref={grid}>
        {rows.map(renderCard)}
      </div>
    );

  if (!loaded)
    return (
      <div className="view" aria-busy={!failed}>
        {body}
        {!desktop && coll && !ui.selecting && !emptyCollection ? (
          <Stats cards={summary} loaded={loaded} status={ui.status} coll={coll} />
        ) : null}
      </div>
    );
  return (
    <div className="view">
      {staleSince ? (
        <div role="status" className="hint p-3">
          Showing saved cards from {new Date(staleSince).toLocaleString()}.{" "}
          <Button size="sm" onClick={retry}>
            Retry
          </Button>
        </div>
      ) : null}
      {!desktop && !coll ? (
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="px-0 text-base"
            onClick={() => open({ panel: "collections" })}
          >
            All cards <ChevronDownIcon size={16} />
          </Button>
          <Stats cards={summary} loaded={loaded} status={ui.status} coll={null} compact />
        </div>
      ) : desktop && (!coll || ui.status === "got") ? (
        <Stats cards={summary} loaded={loaded} status={ui.status} coll={coll} />
      ) : null}
      <SignInHint />
      <section className="collbar" aria-label="Collections">
        <CollectionTabs colls={colls} current={coll} cardCount={cards.length} canWrite={canWrite} />
        {emptyCollection || ui.selecting ? null : (
          <CollectionHead cards={cards} coll={coll} canWrite={canWrite} />
        )}
      </section>
      {binder || emptyCollection ? null : (
        <Filters
          count={rows.length}
          onSelect={canWrite && !ui.selecting && cards.length ? () => startSelecting("", coll) : undefined}
        />
      )}
      {body}
      {!desktop && coll && !ui.selecting && !emptyCollection ? (
        <Stats cards={summary} loaded={loaded} status={ui.status} coll={coll} />
      ) : null}
      {ui.selecting ? <BulkBar cards={cards} visible={rows} coll={coll} /> : null}
    </div>
  );
}
