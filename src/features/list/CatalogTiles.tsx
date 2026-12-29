import { PrintingNotice } from "~/features/cards/PrintingNotice";
import { CardImage } from "~/ui/CardImage";
import { Button } from "~/components/ui/button";
import { useMemo, useState, type ReactNode } from "react";
import { useCards } from "~/features/cards/api";
import { useAddCards, type WantOrGot } from "~/features/cards/create";
import { isGot } from "~/features/cards/pricing";
import { rarityOf, realPrice, setOf, type Catalog, type CatalogCard } from "~/features/catalog/catalog";
import { catalogLiveCard } from "~/features/explore/live";
import { listLookup } from "~/features/explore/onList";
import { formatMoney } from "~/lib/format";
import { tcgImage } from "~/lib/images";
import { PickTile } from "~/ui/PickTile";
import { useToast } from "~/ui/Toast";

interface CatalogTilesProps {
  cat: Catalog;
  rows: readonly CatalogCard[];
  coll: string;
  addAs: WantOrGot;
  reviewFirst?: boolean;
  children?: ReactNode;
}

/** Catalog printings with pictures. Confirm the exact printing and destination before saving. */
export function CatalogTiles({ cat, rows, coll, addAs, reviewFirst, children }: CatalogTilesProps) {
  const { cards } = useCards();
  const { fromLive } = useAddCards();
  const { toast } = useToast();
  const onList = useMemo(() => listLookup(cards), [cards]);
  const [adding, setAdding] = useState<ReadonlySet<number>>(new Set());

  const [confirm, setConfirm] = useState<CatalogCard | null>(null);
  const add = async (c: CatalogCard) => {
    if (adding.has(c.pid)) return;
    const d = catalogLiveCard(cat, c);
    const have = onList(d);
    // Already there with nothing to change: say so rather than claim it was added.
    if (have && (!coll || have.collections.includes(coll)) && (addAs === "want" || isGot(have))) {
      toast(coll ? `${c.name} is already in ${coll}` : `${c.name} is already on your list`);
      return;
    }
    setAdding((s) => new Set(s).add(c.pid));
    try {
      if (await fromLive(d, addAs, coll)) setConfirm(null);
    } finally {
      setAdding((s) => {
        const next = new Set(s);
        next.delete(c.pid);
        return next;
      });
    }
  };

  return (
    <div className="pick-grid add-results">
      {reviewFirst && rows[0] && !confirm ? (
        <Button
          className="col-span-full w-full whitespace-normal"
          variant="default"
          onClick={() => setConfirm(rows[0] ?? null)}
        >
          Review printing · {rows[0].name} #{rows[0].number} · {rarityOf(cat, rows[0])}
          {onList(catalogLiveCard(cat, rows[0])) ? " · On list" : ""}
        </Button>
      ) : null}
      {confirm && rows.includes(confirm) ? (
        <div tabIndex={-1} className="add-confirm col-span-full rounded-xl bg-secondary p-3">
          <div className="flex items-center gap-3">
            <span className="relative block aspect-[5/7] w-20 shrink-0 overflow-hidden rounded-md">
              <CardImage src={tcgImage(confirm.pid)} name={confirm.name} />
            </span>
            <div>
              <strong>
                {confirm.name} · {setOf(cat, confirm).jp ? "JP" : "EN"} · #{confirm.number}
              </strong>
              <p className="hint">
                {setOf(cat, confirm).name} · {rarityOf(cat, confirm)} · {coll || "My list"}
              </p>
            </div>
          </div>
          <PrintingNotice cards={cards} candidate={catalogLiveCard(cat, confirm)} collection={coll} />
          <div className="mt-2 flex gap-2">
            <Button type="button" className="min-h-11 px-3" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              className="min-h-11 flex-1"
              variant="default"
              disabled={adding.has(confirm.pid)}
              onClick={() => void add(confirm)}
            >
              {addAs === "got" ? "Mark Got" : "Add to Want"}
            </Button>
          </div>
        </div>
      ) : null}
      {rows.map((c) => {
        const set = setOf(cat, c);
        const market = realPrice(c.market);
        const have = onList(catalogLiveCard(cat, c));
        const tag = adding.has(c.pid)
          ? "Adding…"
          : have
            ? isGot(have)
              ? "✓ Got it"
              : "✓ On list"
            : market
              ? "~" + formatMoney(market)
              : "+ Add";
        return (
          <PickTile
            active={confirm?.pid === c.pid}
            key={c.pid}
            src={tcgImage(c.pid)}
            name={c.name}
            sub={`${set.jp ? "JP · " : ""}${set.name} · #${c.number}`}
            tag={tag}
            onPick={() => {
              setConfirm(c);
              requestAnimationFrame(() => document.querySelector<HTMLElement>(".add-confirm")?.focus());
            }}
          />
        );
      })}
      {children}
    </div>
  );
}
