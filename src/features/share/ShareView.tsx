import { ArrowUpRightIcon } from "lucide-react";
import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Empty, EmptyDescription } from "~/components/ui/empty";
import { Toggle } from "~/components/ui/toggle";
import { useCallback, useMemo, useState } from "react";
import { useCards } from "~/features/cards/api";
import { cardImageSrc } from "~/features/cards/image";
import { lightboxItem } from "~/features/cards/lightboxItem";
import type { Card } from "~/features/cards/types";
import { formatMoney, plural } from "~/lib/format";
import { useScrollRestoration } from "~/lib/scroll";
import { CardImage } from "~/ui/CardImage";
import { usePhotoGrid } from "~/ui/Lightbox";
import { VirtualGrid } from "~/ui/VirtualGrid";
import { SkeletonGrid } from "~/ui/Skeleton";
import {
  buyUrl,
  giftPrice,
  GIFT_BUDGETS,
  printingOf,
  sharedList,
  withinBudget,
  type GiftBudget,
} from "./share";

function ShareTile({
  card: c,
  onPhoto,
  featured = false,
}: {
  card: Card;
  onPhoto: (() => void) | undefined;
  featured?: boolean;
}) {
  const price = giftPrice(c);
  const printing = printingOf(c);
  const metadata = [
    c.lang === "CN" ? "Simplified Chinese" : c.lang === "JP" ? "Japanese" : "English",
    c.set,
    c.number ? `#${c.number}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <article className={featured ? "share-tile share-featured" : "share-tile"} data-sr={c.id}>
      <button
        type="button"
        className="tile-img"
        aria-label={`Show ${c.name} full screen`}
        onClick={onPhoto}
        disabled={!onPhoto}
      >
        <CardImage src={cardImageSrc(c)} name={c.name} />
      </button>
      <div className="share-info">
        {featured ? <h2 className="sec-title">Most wanted</h2> : null}
        <h3 className="share-name">{c.name}</h3>
        <div className="share-printing">{metadata}</div>
        {printing ? <div className="share-printing">{printing}</div> : null}
        <div className="share-buy">
          <div className="share-quote">
            {price ? (
              <>
                <strong className="share-price num">{formatMoney(price.amount)}</strong>
                <span>{price.label}</span>
              </>
            ) : (
              <span>{c.lang === "CN" ? "No qualifying USD price" : "No price yet"}</span>
            )}
          </div>
          <Button asChild variant="default" size="sm">
            <a
              href={buyUrl(c)}
              target="_blank"
              rel="noopener"
              aria-label={`Shop for ${c.name}, ${metadata}${printing ? `, ${printing}` : ""}`}
            >
              Check listing <ArrowUpRightIcon aria-hidden="true" className="size-4" />
            </a>
          </Button>
        </div>
      </div>
    </article>
  );
}

function Section({
  title,
  cards,
  photoOf,
  scrollKey,
}: {
  title: string;
  cards: readonly Card[];
  photoOf: (card: Card) => (() => void) | undefined;
  scrollKey: string;
}) {
  const renderTile = useCallback(
    (c: Card) => <ShareTile key={c.id} card={c} onPhoto={photoOf(c)} />,
    [photoOf],
  );
  if (!cards.length) return null;
  return (
    <section className="share-sec" aria-label={title}>
      <h2 className="sec-title">{title}</h2>
      {cards.length > 80 ? (
        <VirtualGrid className="list grid" items={cards} scrollKey={scrollKey} renderItem={renderTile} />
      ) : (
        <div className="list grid">{cards.map(renderTile)}</div>
      )}
    </section>
  );
}

/** The public, read-only gift list. No editor controls or collection data beyond the linked scope. */
export function ShareView({ coll }: { coll: string | null }) {
  const { cards, loaded, failed, retry } = useCards();
  const [budget, setBudget] = useState<GiftBudget>(null);
  const list = useMemo(() => sharedList(cards, coll), [cards, coll]);
  const top = useMemo(() => withinBudget(list.top, budget), [list.top, budget]);
  const rest = useMemo(() => withinBudget(list.rest, budget), [list.rest, budget]);
  const [featured, ...otherPriorities] = top;
  const rows = useMemo(() => [...top, ...rest], [top, rest]);
  const toPhoto = useCallback((c: Card) => {
    const src = cardImageSrc(c);
    return src ? lightboxItem(c, src) : null;
  }, []);
  const photoOf = usePhotoGrid(rows, toPhoto);
  const scrollKey = `share:${coll ?? ""}:${budget ?? "any"}`;
  useScrollRestoration(scrollKey, loaded);
  const priorityIsLarger = otherPriorities.length > rest.length;

  let body;
  if (!loaded && !failed) body = <SkeletonGrid className="list grid" count={9} />;
  else if (failed)
    body = (
      <Alert role="alert">
        Couldn&apos;t load the list. <Button onClick={retry}>Try again</Button>
      </Alert>
    );
  else if (!list.count)
    body = (
      <Empty>
        <EmptyDescription>Nothing on this list right now.</EmptyDescription>
      </Empty>
    );
  else if (!rows.length) {
    body = (
      <Empty>
        <EmptyDescription>No cards with a known price fit this budget.</EmptyDescription>
        <Button variant="secondary" onClick={() => setBudget(null)}>
          See all cards
        </Button>
      </Empty>
    );
  } else {
    body = (
      <>
        {featured ? <ShareTile card={featured} onPhoto={photoOf(featured)} featured /> : null}
        <Section
          title="More priority picks"
          cards={otherPriorities}
          photoOf={photoOf}
          scrollKey={priorityIsLarger ? scrollKey : `${scrollKey}:priority`}
        />
        <Section
          title={featured ? "Also wanted" : "Wanted"}
          cards={rest}
          photoOf={photoOf}
          scrollKey={!priorityIsLarger ? scrollKey : `${scrollKey}:wanted`}
        />
      </>
    );
  }

  return (
    <div className="share">
      <header className="share-head">
        <small>Poke Cards</small>
        <h1>Ashton&apos;s want list</h1>
        {coll ? <p className="share-coll">{coll}</p> : null}
        {loaded && !failed && list.count > 0 ? (
          <p className="share-sum">
            {plural(list.count, "card")} still wanted · Match the language, number and finish.
          </p>
        ) : null}
      </header>
      {loaded && !failed && list.count > 0 ? (
        <section className="share-budget" aria-label="Filter by gift budget">
          <h2 className="sec-title">Gift budget</h2>
          <div className="share-budget-options">
            {GIFT_BUDGETS.map((cap) => (
              <Toggle
                key={cap ?? "any"}
                aria-label={cap === null ? "Any budget" : `Up to $${cap}`}
                pressed={budget === cap}
                onClick={() => setBudget(cap)}
              >
                {cap == null ? "Any" : `≤ $${cap}`}
              </Toggle>
            ))}
          </div>
          <p className="share-result-count">
            <span role="status">
              {plural(rows.length, "card")}
              {budget == null ? "" : ` up to $${budget}`}
            </span>
            {" · Only shipped deals include shipping."}
            {budget !== null && list.count > rows.length
              ? ` ${list.count - rows.length} above budget or without a qualifying USD price.`
              : ""}
          </p>
        </section>
      ) : null}
      {body}
      {rows.length > 0 && !failed ? (
        <p className="share-foot">
          Tap a picture to check the printing. Opening a listing won’t reserve a card.
        </p>
      ) : null}
    </div>
  );
}
