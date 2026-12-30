import { usePrintingCatalog } from "./usePrintingCatalog";
import type { Catalog } from "~/features/catalog/catalog";
import { printingMatches, type Candidate, type PrintMatch } from "./printingMatches";
import type { Card } from "./types";

function Row({ match }: { match: PrintMatch }) {
  return (
    <div>
      <strong>{match.title}</strong>
      <div className="text-muted-foreground">{match.detail}</div>
    </div>
  );
}

export function PrintingNotice({
  cards,
  candidate,
  collection,
  catalog,
}: {
  cards: readonly Card[];
  candidate: Candidate;
  collection: string;
  catalog?: Catalog;
}) {
  const resolved = usePrintingCatalog(cards, catalog);
  const [first, ...others] = printingMatches(cards, candidate, collection, resolved);
  if (!first) return null;
  return (
    <div
      role="status"
      className="wide my-1 w-full min-w-0 rounded-lg bg-foreground/5 px-2.5 py-1.5 text-xs leading-snug text-foreground [overflow-wrap:anywhere]"
    >
      <Row match={first} />
      {others.length ? (
        <details key={first.card.id + collection}>
          <summary className="cursor-pointer py-3.5 font-semibold">{others.length} more on your list</summary>
          <div className="grid gap-2">
            {others.map((m) => (
              <Row match={m} key={m.card.id} />
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}

export function BulkPrintingNotice({
  cards,
  selected,
  collection,
}: {
  cards: readonly Card[];
  selected: ReadonlySet<string>;
  collection: string;
}) {
  const catalog = usePrintingCatalog(cards);
  if (!collection || !selected.size) return null;
  const hits = cards.flatMap((c) => {
    if (!selected.has(c.id) || c.collections.includes(collection)) return [];
    const match = printingMatches(cards, c, collection, catalog)[0];
    return match?.here ? [{ c, match }] : [];
  });
  if (!hits.length) return null;
  return (
    <div role="status" className="bulk-matches max-h-24 overflow-y-auto text-sm [overflow-wrap:anywhere]">
      {hits.map(({ c, match }) => (
        <div key={c.id}>
          <b>
            {c.name} #{c.number}
          </b>{" "}
          · {match.title} · {match.detail}
        </div>
      ))}
    </div>
  );
}
