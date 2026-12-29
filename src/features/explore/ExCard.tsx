import type { PrintMatch } from "~/features/cards/printingMatches";
import { cardMenu, type MenuTarget } from "~/features/cards/cardMenu";
import type { Lang } from "~/features/cards/types";
import { useState, type ReactNode } from "react";
import { Button } from "~/components/ui/button";
import { formatMoney } from "~/lib/format";
import { cn } from "~/lib/utils";
import { CardTileIdentity, CardTilePrice } from "~/ui/CardTileCaption";
import { CardImage } from "~/ui/CardImage";
import { CrossIcon, PlusIcon, TickIcon } from "~/ui/icons";
import { quickWantLabels } from "./display";

interface ExCardProps {
  actions?: MenuTarget;
  match?: PrintMatch;
  /** The scroll-restoration anchor id. */
  sr: string;
  label: string;
  img: string | null | undefined;
  alternateImg?: string;
  name: string;
  set: string;
  number?: string;
  language?: Lang;
  printing?: string;
  reason?: string;
  /** The price, or "No price yet", and what follows it on the bottom line. */
  line: ReactNode;
  onOpen: () => void;
  /** Shows the card full screen when its picture is tapped; without it the picture opens the sheet too. */
  onPhoto?: (() => void) | undefined;
  className?: string;
  privateImageRequest?: boolean;
  /** Drawn over the picture, like the JP badge. */
  badge?: string;
  /** The collection a pick is for, shown above its name. */
  coll?: string;
}

/**
 * A card tile in Explore's grids. The tile is a plain container: a button stretched over it opens the
 * card, and the picture's button (full screen) and any quick actions on the bottom line sit above it,
 * so no control is nested in another (styles/explore.css).
 */
export function ExCard({
  actions,
  match,
  sr,
  label,
  img,
  alternateImg,
  name,
  set,
  number,
  language,
  printing,
  reason,
  line,
  onOpen,
  onPhoto,
  className,
  badge,
  privateImageRequest,
  coll,
}: ExCardProps) {
  return (
    <article className={"ex-card" + (className ? " " + className : "")} data-sr={sr} {...cardMenu(actions)}>
      <button className="card-open" type="button" aria-label={label} onClick={onOpen} />
      <div className="tile-img">
        <CardImage
          src={img}
          alternateSrc={alternateImg}
          name={name}
          referrerPolicy={privateImageRequest ? "no-referrer" : undefined}
        />
        {badge || match ? (
          <span
            className="tile-badge flex max-w-[calc(100%-10px)] flex-wrap gap-x-2 gap-y-1"
            title={match?.text}
          >
            {badge ? <span>{badge}</span> : null}
            {match ? (
              <span>
                {match.alternate ? "Same art" : "Saved"} · {match.card.lang} · {match.status}
              </span>
            ) : null}
          </span>
        ) : null}
        {onPhoto ? (
          <button
            className="photo-open"
            type="button"
            aria-label={`Show ${name} full screen`}
            onClick={onPhoto}
          />
        ) : null}
      </div>
      {coll ? <div className="ex-coll">{coll}</div> : null}
      <div className="ex-name">{name}</div>
      <CardTileIdentity set={set} number={number} language={language} printing={printing} />
      {reason ? (
        <div className="ex-reason" title={reason}>
          {reason}
        </div>
      ) : null}
      <div className="ex-line">{line}</div>
    </article>
  );
}

/** "✓ Got it" or "✓ On list" for a card already on the list. */
export const AddedMark = ({ have }: { have: boolean }) => (
  <span className="ex-added">{have ? "✓ Got it" : "Wanted"}</span>
);

/** The round quick actions on a tile's bottom line: 32px, sunken, a 16px icon. */
const quick = "text-foreground [&_svg:not([class*='size-'])]:size-4";

/** The + on a tile: adds the card as wanted, showing a tick straight away and going back if it fails. */
export function QuickWant({
  match,
  name,
  coll,
  onWant,
}: {
  name: string;
  coll: string;
  match?: PrintMatch;
  onWant: () => Promise<boolean>;
}) {
  const [done, setDone] = useState(false);
  const { label, title } = quickWantLabels(name, coll);
  return (
    <Button
      size="icon-sm"
      // Solid ink once added; it stays that way rather than greying out while disabled.
      className={cn(quick, done && "bg-foreground text-background disabled:opacity-100")}
      aria-label={label}
      aria-description={match ? match.text : undefined}
      title={match ? title + " · " + match.text : title}
      // W on a desktop presses it (app/useShortcuts.ts).
      data-act="want"
      disabled={done}
      onClick={() => {
        setDone(true);
        void onWant().then((ok) => {
          if (!ok) setDone(false);
        });
      }}
    >
      {done ? <TickIcon /> : <PlusIcon />}
    </Button>
  );
}

/** The × on a pick's tile: passes on it without opening it. */
export const PassButton = ({ name, onPass }: { name: string; onPass: () => void }) => (
  <Button
    size="icon-sm"
    className={cn(quick, "text-muted-foreground")}
    aria-label={`Pass on ${name}`}
    title="Not for me"
    data-act="pass"
    onClick={() => onPass()}
  >
    <CrossIcon />
  </Button>
);

/** A price on a tile, or "No price yet". */
export function PriceTag({ market }: { market: number | null }) {
  const priced = market != null && Number.isFinite(market) && market > 0;
  return (
    <CardTilePrice amount={priced ? formatMoney(market) : null} label={priced ? "Market" : "No price yet"} />
  );
}
