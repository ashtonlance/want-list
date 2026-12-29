import { PrintingNotice } from "~/features/cards/PrintingNotice";
import { useMemo, useState } from "react";
import { Button } from "~/components/ui/button";
import { useOverlayNav } from "~/app/overlayNav";
import { useCards } from "~/features/cards/api";
import { useAddCards, type WantOrGot } from "~/features/cards/create";
import { isGot } from "~/features/cards/pricing";
import { gemRows, type GemCard } from "~/features/explore/gems/catalog";
import { listLookup } from "~/features/explore/onList";
import { CardImage } from "~/ui/CardImage";

export default function GemMatches({
  query,
  coll,
  addAs,
}: {
  query: string;
  coll: string;
  addAs: WantOrGot;
}) {
  const rows = useMemo(() => gemRows("all", query.replace(/\bcn\b/gi, ""), ""), [query]);
  const { cards } = useCards();
  const lookup = useMemo(() => listLookup(cards), [cards]);
  const { fromLive } = useAddCards();
  const { open } = useOverlayNav();
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState(12);
  const exact = rows.length === 1 ? rows[0] : undefined;
  const related = exact
    ? gemRows(exact.setId, exact.name, exact.gem.finish).filter(
        (x) => x.name === exact.name && x.id !== exact.id,
      )
    : [];
  const render = (d: GemCard) => {
    const have = lookup(d);
    const owned = have !== null && isGot(have);
    const inPlace = have && (!coll || have.collections.includes(coll)) && (owned || addAs === "want");
    const active = selected === d.id;
    return (
      <div key={d.id} className={"gem-hit" + (active ? " active" : "")}>
        <button
          type="button"
          className="flex w-full items-center gap-3 border-0 bg-transparent p-0 text-left"
          disabled={busy}
          aria-expanded={inPlace ? undefined : active}
          onClick={() => (inPlace ? open({ card: have.id }) : setSelected(active ? "" : d.id))}
        >
          <span className="thumb relative block aspect-[5/7] w-20 shrink-0 overflow-hidden rounded-md">
            <CardImage src={d.img} name={d.name} />
          </span>
          <span className="grid min-w-0 gap-1 text-sm">
            <b className="text-base">{d.name} · CN</b>
            <span>
              <b>{d.number}</b> · {d.rarity} {d.gem.finish}
            </span>
            <span className="text-muted-foreground">
              {d.setId} · {d.set}
              {d.gem.preview ? " · Preview" : ""}
            </span>
            <span className="font-semibold">
              {owned ? "✓ Owned" : have ? "On your want list" : "Choose printing"}
              {inPlace ? " · View card" : ""}
            </span>
          </span>
        </button>
        {active && !inPlace ? (
          <>
            <PrintingNotice cards={cards} candidate={d} collection={coll} />
            <Button
              className="mt-2 min-h-11 w-full whitespace-normal"
              variant="default"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  if (await fromLive(d, addAs, coll)) setSelected("");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy
                ? "Saving…"
                : `${owned ? "Keep Got" : addAs === "got" ? "Got" : "Want"} · ${coll || "My list"}`}
            </Button>
          </>
        ) : null}
      </div>
    );
  };
  return (
    <div className="my-3 grid gap-3">
      <b role="status">
        {rows.length === 0
          ? "No Gem Pack matches"
          : exact
            ? "One printing"
            : `${rows.length} Chinese Gem Pack printings`}
      </b>
      {rows.slice(0, limit).map(render)}
      {rows.length > limit ? <Button onClick={() => setLimit(limit + 12)}>Show more</Button> : null}
      {related.length ? (
        <>
          <b>Same finish, different number</b>
          {related.map(render)}
        </>
      ) : null}
      <p className="hint">Check both parts of the number and the finish before adding.</p>
    </div>
  );
}
