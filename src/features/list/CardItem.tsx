import { cardMenu } from "~/features/cards/cardMenu";
import { gemPrice, gemIdentity, useGemPrices } from "~/features/explore/gems/prices";
import { CheckIcon } from "lucide-react";
import { Toggle } from "~/components/ui/toggle";
import { compareCollectionNames } from "~/features/cards/collections";
import { CollChip } from "~/features/cards/CollChip";
import { cardImageSrc } from "~/features/cards/image";
import { cardDrop, sharePct, type PriceHistory, type PriceDrop } from "~/features/cards/history";
import { ownedBadge, ownedOf } from "~/features/cards/owned";
import { isGot, shortPrice } from "~/features/cards/pricing";
import type { Card } from "~/features/cards/types";
import { formatDate } from "~/lib/format";
import { CardTileIdentity, CardTilePrice } from "~/ui/CardTileCaption";
import { CardImage } from "~/ui/CardImage";
import { StarIcon, StarMark } from "~/ui/icons";
import { showCollection } from "./state";

interface ItemProps {
  showStatus?: boolean;
  card: Card;
  history: PriceHistory | null | undefined;
  selecting: boolean;
  selected: boolean;
  onPriority?: (card: Card, on: boolean) => void;
  /** Opens the card, or toggles it while selecting. */
  onActivate: (card: Card) => void;
  /** Shows the card full screen when its picture is tapped (not while selecting). */
  onPhoto?: (() => void) | undefined;
}

function Check({ on }: { on: boolean }) {
  return (
    <span className={"check" + (on ? " on" : "")}>
      {on ? <CheckIcon className="size-3.5" strokeWidth={3} aria-hidden="true" /> : null}
    </span>
  );
}

/** What a card's open button reads out: name, printing, set, and whether it's got or its price. */
function cardLabel(c: Card, drop: PriceDrop | null): string {
  const sp = shortPrice(c);
  return (
    c.name +
    (c.variant ? `, ${c.variant}` : "") +
    (c.set ? `, ${c.set}` : "") +
    (isGot(c) ? ", got it" : sp?.amt ? `, ${sp.amt}` : "") +
    (drop ? `, down ${sharePct(drop.share)}` : "")
  );
}

/** The button over a tile's or row's picture that shows it full screen; none while selecting. */
function PhotoButton({ name, onPhoto }: { name: string; onPhoto: () => void }) {
  return (
    <button className="photo-open" type="button" aria-label={`Show ${name} full screen`} onClick={onPhoto} />
  );
}

/*
 * A tile or row is a plain container. Its .card-open button, stretched over it, opens the card (or
 * toggles it while selecting); the picture's button and the row's chips and star sit above it, so no
 * control is nested in another (styles/cards.css).
 */

/** Keep this subscription off normal tiles. Manual USD prices and deals still take priority. */
function GemListPrice({ card, row = false }: { card: Card; row?: boolean }) {
  const key = gemIdentity(card)?.key;
  const { data } = useGemPrices(!!key);
  const amount = key && data?.items[key]?.average;
  const value = amount ? gemPrice(amount, data.fx) : null;
  const label = !value ? "No price yet" : data?.fx ? "30d est." : "30d avg";
  if (row)
    return (
      <>
        {value ? <span className="amt">{value}</span> : null}
        <small>{label}</small>
      </>
    );
  return <CardTilePrice amount={value} label={label} />;
}

/** A card in the grid layout. */
export function CardTile({
  showStatus = true,
  card: c,
  history,
  selecting,
  selected,
  onActivate,
  onPhoto,
}: ItemProps) {
  const got = isGot(c);
  const sp = shortPrice(c);
  const drop = sp?.label === "market" ? cardDrop(history, c) : null;
  const label = cardLabel(c, drop) + (selecting ? (selected ? ", selected" : ", not selected") : "");
  return (
    <article
      className={"tile" + (got ? " got" : "") + (selected ? " sel" : "")}
      data-sr={c.id}
      {...cardMenu(selecting ? undefined : { saved: c.id })}
    >
      <button className="card-open" type="button" aria-label={label} onClick={() => onActivate(c)} />
      <div className="tile-img">
        <CardImage src={cardImageSrc(c)} name={c.name} />
        {c.priority ? (
          <span className="tile-star" aria-hidden="true">
            <StarMark />
          </span>
        ) : null}
        {selecting ? <Check on={selected} /> : null}
        {onPhoto && !selecting ? <PhotoButton name={c.name} onPhoto={onPhoto} /> : null}
      </div>
      <div className="tile-name">{c.name}</div>
      <CardTileIdentity set={c.set} number={c.number} language={c.lang} printing={c.variant || c.tcg?.sub} />
      <div className="ex-line">
        {c.lang === "CN" && sp && !sp.amt ? (
          <GemListPrice card={c} />
        ) : sp ? (
          <CardTilePrice amount={sp.amt} label={sp.label} deal={sp.deal} />
        ) : null}
        {drop ? <span className="drop">↓{sharePct(drop.share)}</span> : null}
        {showStatus || (got && ownedBadge(ownedOf(c)) !== "Got it") ? (
          <span className="ex-added">{got ? ownedBadge(ownedOf(c)) : "Wanted"}</span>
        ) : null}
      </div>
    </article>
  );
}

/** A card in the list layout. */
export function CardRow({
  card: c,
  history,
  selecting,
  selected,
  onPriority,
  onActivate,
  onPhoto,
}: ItemProps) {
  const got = isGot(c);
  const sp = shortPrice(c);
  const drop = sp?.label === "market" ? cardDrop(history, c) : null;
  const src = cardImageSrc(c);
  return (
    <article
      className={"row" + (got ? " got" : "") + (selected ? " sel" : "")}
      data-sr={c.id}
      {...cardMenu(selecting ? undefined : { saved: c.id })}
    >
      <button
        className="card-open"
        type="button"
        aria-pressed={selecting ? selected : undefined}
        aria-label={selecting ? (selected ? "Unselect " : "Select ") + c.name : cardLabel(c, drop)}
        onClick={() => onActivate(c)}
      />
      <div className={"thumb" + (src ? "" : " empty")}>
        {src ? <CardImage src={src} name={c.name} /> : "No photo"}
        {selecting ? <Check on={selected} /> : null}
        {onPhoto && !selecting ? <PhotoButton name={c.name} onPhoto={onPhoto} /> : null}
      </div>
      <div className="who">
        <div className="name">
          {c.name}
          {c.variant ? <span className="tag">{c.variant}</span> : null}
          {c.lang === "CN" ? <span className="tag">Simplified Chinese</span> : null}
          {c.lang === "JP" ? <span className="tag">Japanese</span> : null}
        </div>
        <div className="meta">
          <span>{c.set || "Set unknown"}</span>
          {c.number ? <span className="num">#{c.number}</span> : null}
          <span>added {formatDate(c.addedAt)}</span>
        </div>
        {got || c.collections.length ? (
          <div className="flags">
            {got ? <span className="flag">{ownedBadge(ownedOf(c))}</span> : null}
            {[...c.collections].sort(compareCollectionNames).map((n) => (
              <CollChip key={n} name={n} onClick={() => showCollection(n)} />
            ))}
          </div>
        ) : null}
      </div>
      <div className="rprice">
        {onPriority && !selecting ? (
          <Toggle
            variant="default"
            className="star -m-1.5 min-h-0 p-1.5 leading-none [&_svg]:size-[18px]"
            pressed={c.priority}
            aria-label="Priority"
            title="Mark as priority"
            onPressedChange={(on) => onPriority(c, on)}
          >
            <StarIcon filled={c.priority} />
          </Toggle>
        ) : c.priority ? (
          <span className="prio-mark" aria-label="Priority">
            <StarMark />
          </span>
        ) : null}
        {sp?.amt ? <span className={"amt" + (sp.deal ? " deal" : "")}>{sp.amt}</span> : null}
        {drop ? (
          <small className="drop">↓ {sharePct(drop.share)} lately</small>
        ) : c.lang === "CN" && sp && !sp.amt ? (
          <GemListPrice card={c} row />
        ) : sp ? (
          <small>{sp.label}</small>
        ) : null}
      </div>
    </article>
  );
}
