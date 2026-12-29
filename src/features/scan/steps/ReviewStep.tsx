import { useCards } from "~/features/cards/api";
import { isGot } from "~/features/cards/pricing";
import { listLookup } from "~/features/explore/onList";
import { Button } from "~/components/ui/button";
import { useState, type CSSProperties } from "react";
import { cleanName, plural } from "~/lib/format";
import { tcgImage } from "~/lib/images";
import { markReady, onArrive } from "~/ui/fadeIn";
import { DEFAULT_NAME, willSave, type ScanCell } from "../session";

interface ReviewStepProps {
  pages: ScanCell[][];
  cols: number;
  pockets: number;
  /** The binder the pages go into, or null for a new one called `name`. */
  destName: string | null;
  name: string;
  onFix: (i: number) => void;
  onSave: () => void;
  onRetry: (page: number) => void;
  onStartOver: () => void;
}

export function ReviewStep({
  pages,
  cols,
  pockets,
  destName,
  name,
  onFix,
  onSave,
  onRetry,
  onStartOver,
}: ReviewStepProps) {
  const all = pages.flat();
  const cards = all.filter(willSave).length;
  const lookup = listLookup(useCards().cards);
  const unique = new Map(
    all.filter(willSave).map(({ pick }) => [pick.pid, lookup({ ...pick, number: pick.no })]),
  );
  const add = [...unique.values()].filter((c) => !c).length;
  const mark = [...unique.values()].filter((c) => c && !isGot(c)).length;
  const uncertain = all.findIndex((c) => c.state === "check");
  const first = uncertain >= 0 ? uncertain : all.findIndex((c) => c.state === "none");
  const check = all.filter((c) => c.state === "check").length;
  const none = all.filter((c) => c.state === "none").length;
  const issues = [check ? `${check} to check` : "", none ? `${none} unread` : ""].filter(Boolean);
  const gridStyle: CSSProperties & Record<"--cols", number> = { "--cols": cols };
  const where = destName
    ? `adds ${plural(pages.length, "page")} to ${destName}`
    : `makes a binder called ${cleanName(name) || DEFAULT_NAME}`;

  return (
    <>
      <p className="scan-sum" role="status">
        <b>{plural(cards, "card")} found</b>
        {issues.length ? `. ${issues.join(", ")}.` : ". Review the empty pockets before saving."}
      </p>
      <p className="hint">
        Check proposed matches. For unread pockets, choose a card or confirm Empty. Retry keeps your confirmed
        choices.
      </p>
      {first >= 0 ? <Button onClick={() => onFix(first)}>Review first uncertain pocket</Button> : null}
      {pages.map((pg, pi) => (
        <div className="page scan-page" key={pi}>
          <div className="page-label">Page {pi + 1}</div>
          <Button className="mb-2" onClick={() => onRetry(pi)}>
            Adjust page and retry
          </Button>
          <div className="pockets" style={gridStyle}>
            {pg.map((c, ci) => {
              const i = pi * pockets + ci;
              // Keyed by the pick too, so a fixed pocket forgets that the old picture failed to load.
              return (
                <ScanTile
                  key={`${ci}:${c.pick?.pid ?? ""}`}
                  cell={c}
                  pocket={ci + 1}
                  onClick={() => onFix(i)}
                />
              );
            })}
          </div>
        </div>
      ))}
      <div className="scan-foot">
        <p className="hint">
          {add} new · {mark} moving from Want to Got · {all.length - cards - none} empty · {none} unread.
          Saving {where}.
        </p>
        <Button variant="default" className="w-full" disabled={!cards || check + none > 0} onClick={onSave}>
          {check + none
            ? "Check " + plural(check + none, "pocket") + " first"
            : cards
              ? "Save " + plural(cards, "card")
              : "Choose a card to save"}
        </Button>
        <Button className="w-full" onClick={onStartOver}>
          Start over
        </Button>
      </div>
    </>
  );
}

interface ScanTileProps {
  cell: ScanCell;
  /** Position on its page, from 1. */
  pocket: number;
  onClick: () => void;
}

function ScanTile({ cell, pocket, onClick }: ScanTileProps) {
  // The match picture that wouldn't load, so picking another card tries again.
  const [failed, setFailed] = useState<string | null>(null);
  const { state, pick, photo } = cell;
  const label =
    state === "empty"
      ? "Empty pocket"
      : pick
        ? `${pick.name}${state === "check" ? ", check this" : ""}`
        : "Couldn't read, pick a card";
  // The match's picture where there is one; the pocket's own photo otherwise, or if that picture won't load.
  const match = pick && state !== "none" ? tcgImage(pick.pid) : null;
  const src = match && failed !== match ? match : photo;
  return (
    <button
      className={"pocket bpocket scan-tile" + (state === "empty" ? " empty" : "")}
      type="button"
      aria-label={`Pocket ${pocket}: ${label}`}
      onClick={onClick}
    >
      {state === "empty" ? (
        <span className="plus">Empty</span>
      ) : (
        <>
          <img
            key={src}
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            className="fade-img"
            ref={markReady}
            onLoad={onArrive}
            onError={() => setFailed(match)}
          />
          {state === "check" ? <span className="scan-flag">Check</span> : null}
          {state === "none" ? <span className="scan-flag">Unread</span> : null}
        </>
      )}
    </button>
  );
}
