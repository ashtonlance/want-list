import { useState } from "react";
import { Button } from "~/components/ui/button";
import type { Card } from "~/features/cards/types";
import { formatDate } from "~/lib/format";
import type { LiveCard } from "../tcgdex";
import { eur, gemPrice, gemIdentity, useGemPrices } from "./prices";

/** The same read-only check for guest browsing, owned cards and the want list. */
export function GemPrices({ card }: { card: Card | LiveCard }) {
  const identity = gemIdentity(card);
  const guide = useGemPrices(!!identity);
  const [checked, setChecked] = useState(false);
  if (!identity) return <p className="ex-meta">No exact Gem Pack number for this card.</p>;
  const quote = guide.data?.items[identity.key];
  const date = guide.data?.asOf;
  const fx = guide.data?.fx;
  const stale = date && guide.dataUpdatedAt - Date.parse(date) > 72 * 3600_000;
  const feedback = guide.isError
    ? guide.data
      ? "Refresh failed. Showing the previous guide."
      : "Guide unavailable. Try the marketplace links."
    : guide.isFetching
      ? "Checking prices…"
      : checked
        ? "Checked the latest published guide."
        : "";
  return (
    <section
      className="mt-1 flex min-w-0 flex-col gap-2 rounded-xl bg-secondary p-3"
      aria-label="Gem Pack prices"
    >
      {quote && date ? (
        <>
          <div className="font-semibold">Cardmarket · {identity.key.split(" ")[0]}</div>
          <div className="grid grid-cols-2 gap-2 tabular-nums">
            {(
              [
                ["30-day average", quote.average],
                ["Lowest ask", quote.low],
              ] as const
            ).map(([label, amount]) => (
              <div key={label}>
                <div className="ex-meta">{label}</div>
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <strong className="text-2xl tracking-tight">{amount ? gemPrice(amount, fx) : "—"}</strong>
                </div>
              </div>
            ))}
          </div>
          <details>
            <summary className="cursor-pointer py-2 text-sm">
              {fx
                ? fx.fallback
                  ? "USD estimates · Saved ECB rate " + formatDate(fx.date)
                  : "USD estimates"
                : "EUR"}{" "}
              · Guide {formatDate(date.slice(0, 10))}
            </summary>
            <p className="ex-meta">
              {fx ? (
                <>
                  30 days <span>{quote.average ? eur(quote.average) : "—"}</span> · Ask{" "}
                  <span>{quote.low ? eur(quote.low) : "—"}</span>
                  <br /> ECB · <time dateTime={fx.date}>{formatDate(fx.date)}</time>
                  <br />
                  €1 = ${fx.usdPerEur} · Cardmarket EUR
                </>
              ) : (
                "Cardmarket EUR · USD rate unavailable"
              )}
              <br />
              Guide updated{" "}
              <time dateTime={date}>
                {formatDate(date.slice(0, 10))} · {date.slice(11, 16)} UTC
              </time>
            </p>
            <p className="text-sm font-medium">Guide estimates are excluded from USD totals.</p>
          </details>
          {stale ? <p className="ex-meta">This guide is more than three days old.</p> : null}
        </>
      ) : guide.data ? (
        <p className="ex-meta">No Cardmarket price for this printing yet.</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <Button
          variant="secondary"
          size="sm"
          disabled={guide.isFetching}
          onClick={() => {
            setChecked(true);
            void guide.refetch();
          }}
        >
          Refresh guide
        </Button>
        {quote ? (
          <a
            className="font-semibold text-foreground underline underline-offset-2"
            href={`https://www.cardmarket.com/Pokemon/Products?idProduct=${quote.product}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Cardmarket
          </a>
        ) : (
          <a
            className="font-semibold text-foreground underline underline-offset-2"
            href={identity.asking}
            target="_blank"
            rel="noopener noreferrer"
          >
            eBay listings
          </a>
        )}
        <a
          className="font-semibold text-foreground underline underline-offset-2"
          href={identity.sold}
          target="_blank"
          rel="noopener noreferrer"
        >
          eBay sold
        </a>
      </div>
      <div className="ex-meta empty:hidden" role="status">
        {feedback}
      </div>
    </section>
  );
}
