import type { StatusFilter } from "~/features/cards/filters";
import { collectionValue, gainWord, signedMoney, valueEach } from "~/features/cards/owned";
import { formatMoney } from "~/lib/format";
import { isGot, priceOf } from "~/features/cards/pricing";
import type { Card } from "~/features/cards/types";
import { useCollections } from "~/features/cards/useCollections";

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <span>
      <b>{value}</b> {label}
    </span>
  );
}

const dollars = (n: number) => formatMoney(Math.round(n)).replace(/\.00$/, "");

/**
 * Under the Got filter: what the cards on screen are worth and, where prices paid are recorded, how
 * those copies have done against what they cost.
 */
function GotStats({ cards }: { cards: readonly Card[] }) {
  const v = collectionValue(cards);
  const gain = Math.round(v.gain);
  const valued = cards.filter((c) => isGot(c) && valueEach(c) != null).length;
  return (
    <div className="stats">
      <Stat value={String(v.cards)} label={v.copies > v.cards ? `cards, ${v.copies} copies` : "got"} />
      {valued ? <Stat value={dollars(v.worth)} label="worth" /> : null}
      {valued < v.cards ? (
        <Stat
          value={String(v.cards - valued)}
          label={
            cards.some((c) => isGot(c) && c.lang === "CN" && valueEach(c) == null)
              ? "outside total · Gem estimates excluded"
              : "without a value"
          }
        />
      ) : null}
      {v.hasPaid ? (
        <Stat
          value={signedMoney(gain, dollars)}
          label={`${gainWord(gain)} on ${dollars(v.paid)} paid for valued copies`}
        />
      ) : null}
    </div>
  );
}

export function Stats({
  cards,
  loaded,
  status,
  coll,
  compact = false,
}: {
  cards: readonly Card[];
  loaded: boolean;
  status: StatusFilter;
  /** The collection on screen, which the Got totals cover; null for the whole list. */
  coll: string | null;
  compact?: boolean;
}) {
  const collCount = useCollections().collections.length;
  if (!loaded) {
    return (
      <div className="stats">
        <span>Loading the list…</span>
      </div>
    );
  }
  const scoped = coll ? cards.filter((c) => c.collections.includes(coll)) : cards;
  if (status === "got" && !compact)
    return <GotStats cards={coll ? cards.filter((c) => c.collections.includes(coll)) : cards} />;
  const want = scoped.filter((c) => !isGot(c));
  const total = want.reduce((s, c) => s + (priceOf(c) ?? 0), 0);
  const unpriced = want.filter((c) => priceOf(c) == null).length;
  const deals = want.filter((c) => c.deal?.total != null).length;
  const summary =
    status === "got"
      ? `${collectionValue(scoped).copies} copies`
      : `${want.length} wanted${want.length > unpriced ? ` · ${dollars(total)} for ${want.length - unpriced}` : ""}`;
  const numbers =
    status === "got" ? (
      <GotStats cards={scoped} />
    ) : (
      <div className="stats">
        <Stat value={String(want.length)} label="wanted" />
        {want.length > unpriced ? (
          <Stat value={dollars(total)} label={`for ${want.length - unpriced} priced wants`} />
        ) : null}
        {unpriced ? (
          <Stat
            value={String(unpriced)}
            label={want.some((c) => c.lang === "CN" && priceOf(c) == null) ? "outside total" : "unpriced"}
          />
        ) : null}
        {deals ? <Stat value={String(deals)} label="shipped deals" /> : null}
        {coll ? null : <Stat value={String(collCount)} label="collections" />}
      </div>
    );
  if (!compact) return numbers;
  return (
    <details className="ml-auto text-right text-sm">
      <summary className="min-h-11 cursor-pointer py-3 text-muted-foreground">{summary}</summary>
      {numbers}
    </details>
  );
}
