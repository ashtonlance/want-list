import { useMemo, useState } from "react";
import { Button } from "~/components/ui/button";
import { useAuth } from "~/features/auth/AuthProvider";
import { useCards, useCardWrites } from "~/features/cards/api";
import { isGot } from "~/features/cards/pricing";
import { formatMoney } from "~/lib/format";
import { useOnline } from "~/lib/online";
import { useStore } from "~/lib/store";
import { CardImage } from "~/ui/CardImage";
import { usePhotoGrid, type LightboxItem } from "~/ui/Lightbox";
import { PokemonSearch } from "~/ui/PokemonSearch";
import { Select } from "~/ui/Select";
import { useToast } from "~/ui/Toast";
import {
  filterTradeCards,
  printingLine,
  samePrinting,
  toTradeCard,
  TRADE_LIMIT,
  type TradeCard,
  type TradeFilters,
} from "./shortlist";
import { tradeShortlist, updateTradeShortlist } from "./shortlistStore";

const NO_FILTERS: TradeFilters = { query: "", language: "all", underTwenty: false };
const LANGUAGES = [
  { value: "all", label: "All languages" },
  { value: "EN", label: "English" },
  { value: "JP", label: "Japanese" },
  { value: "CN", label: "Simplified Chinese" },
] as const;
const PAGE = 24;

const photo = (card: TradeCard): LightboxItem | null =>
  card.image
    ? { id: card.id, src: card.image, name: card.name, caption: printingLine(card), mark: "Wanted" }
    : null;

export function TradeView() {
  const { cards, loaded, failed, retry } = useCards();
  const { canWrite } = useAuth();
  const { update } = useCardWrites();
  const online = useOnline();
  const { toast, toastUndo } = useToast();
  const pinned = useStore(tradeShortlist);
  const [adding, setAdding] = useState(false);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [chooserFilters, setChooserFilters] = useState(NO_FILTERS);
  const [show, setShow] = useState(PAGE);
  const [busy, setBusy] = useState<string | null>(null);
  const byId = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);
  const active = useMemo(
    () =>
      pinned.flatMap((saved) => {
        if (!loaded || !online) return [saved];
        const current = byId.get(saved.id);
        return current && !isGot(current) && samePrinting(current, saved) ? [toTradeCard(current)] : [];
      }),
    [byId, pinned, loaded, online],
  );
  const visible = useMemo(() => filterTradeCards(active, filters), [active, filters]);
  const photoOf = usePhotoGrid(visible, photo);
  const available = useMemo(
    () =>
      adding
        ? filterTradeCards(cards.filter((card) => !isGot(card)).map(toTradeCard), chooserFilters).sort(
            (a, b) => a.name.localeCompare(b.name) || a.set.localeCompare(b.set),
          )
        : [],
    [adding, cards, chooserFilters],
  );

  function reportStorage(saved: boolean) {
    if (!saved) toast("Device storage is unavailable. Changes last only while the app is open.");
  }

  function togglePin(card: TradeCard) {
    const current = tradeShortlist.get();
    const old = current.find((item) => item.id === card.id);
    const matches = old && active.some((item) => item.id === old.id);
    if (!matches && !old && current.length >= TRADE_LIMIT) {
      toast("Shortlist full. Remove a card before adding more.");
      return;
    }
    const saved = updateTradeShortlist((items) => [
      ...items.filter((item) => item.id !== card.id),
      ...(matches ? [] : [card]),
    ]);
    if (saved) toast(matches ? "Unpinned on this device" : "Saved on this device");
    else reportStorage(false);
  }

  function removePin(card: TradeCard) {
    reportStorage(updateTradeShortlist((items) => items.filter((item) => item.id !== card.id)));
  }

  async function markGot(card: TradeCard) {
    if (busy || !canWrite || !navigator.onLine) return;
    const recent = byId.get(card.id);
    if (!recent) return;
    const previousOwnership = JSON.stringify(recent.owned);
    setBusy(card.id);
    const result = await update(card, (current) =>
      !isGot(current) && samePrinting(current, card) && JSON.stringify(current.owned) === previousOwnership
        ? { status: "got" }
        : null,
    );
    setBusy(null);
    if (result !== "saved") {
      if (result === "unchanged") toast("This card changed or is no longer on the want list.");
      if (result === "failed") toast("Couldn't mark it Got. Check your connection and try again.");
      return;
    }
    const originalIndex = tradeShortlist.get().findIndex((item) => item.id === card.id);
    const savedRemoval = updateTradeShortlist((items) => items.filter((item) => item.id !== card.id));
    toastUndo(
      savedRemoval
        ? `Marked ${card.name} Got`
        : "Marked Got online. The device shortlist could not be saved.",
      () => {
        void (async () => {
          if (!navigator.onLine) {
            toast("Reconnect to undo. The card is still marked Got.");
            return;
          }
          const undone = await update(card, (current) =>
            isGot(current) &&
            samePrinting(current, card) &&
            JSON.stringify(current.owned) === previousOwnership
              ? { status: "want" }
              : null,
          );
          if (undone === "saved") {
            const stored = updateTradeShortlist((items) => {
              if (items.some((item) => item.id === card.id) || items.length >= TRADE_LIMIT) return items;
              const next = [...items];
              next.splice(Math.max(0, originalIndex), 0, card);
              return next;
            });
            if (stored && tradeShortlist.get().some((item) => item.id === card.id))
              toast(`Put ${card.name} back on the shortlist`);
            else toast("Restored to the want list. Couldn't restore the shortlist entry.");
          } else if (undone === "unchanged") toast("This card changed since the trade. Nothing was undone.");
          else if (undone === "failed") toast("Couldn't undo. Check your connection and try again.");
        })();
      },
    );
  }

  return (
    <div className="pb-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3 max-lg:mb-2 max-lg:items-center max-lg:gap-1">
        <div>
          <h2 className="m-0 text-base font-semibold lg:hidden">{adding ? "Wanted cards" : "Shortlist"}</h2>
          <p className="m-0 text-xs text-muted-foreground lg:hidden">
            {adding ? "Pins don’t edit My list" : "On this device"}
          </p>
          <h2 className="mb-1 text-lg font-semibold max-lg:hidden">
            {adding ? "Choose wanted cards" : "At the trade table"}
          </h2>
          <p className="m-0 max-w-2xl text-sm text-muted-foreground max-lg:hidden">
            {adding
              ? "Pin exact printings from My list. Pinning doesn't change your shared list."
              : "Your shortlist stays on this device. Open it before you go so the app can cache the art."}
          </p>
        </div>
        <Button variant={adding ? "default" : "secondary"} onClick={() => setAdding(!adding)}>
          {adding ? `Done · ${active.length} pinned` : "Choose cards"}
        </Button>
      </div>
      {!adding ? (
        <>
          <TradeControls filters={filters} onChange={setFilters} />
          <p className="my-3 text-sm text-muted-foreground max-lg:my-1.5" role="status">
            {visible.length === active.length
              ? `${active.length} pinned`
              : `${visible.length} of ${active.length} pinned`}
            {" · "}
            {online
              ? canWrite
                ? "Got updates My list online"
                : "Only signed-in editors can mark Got"
              : "Offline · prices and art may be out of date"}
          </p>
          {active.length > 0 && visible.length === 0 ? (
            <p className="hint">No pinned cards match these filters.</p>
          ) : null}
          {active.length === 0 ? (
            <p className="hint">
              Nothing pinned yet. Choose cards before heading out, or start with a name like Gengar.
            </p>
          ) : null}
          {loaded && online && pinned.length > active.length ? (
            <p className="hint">
              Some pins no longer match wanted printings.{" "}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  const activeIds = new Set(active.map((card) => card.id));
                  reportStorage(
                    updateTradeShortlist((items) => items.filter((card) => activeIds.has(card.id))),
                  );
                }}
              >
                Clear inactive pins
              </Button>
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
            {visible.map((card) => {
              const openPhoto = photoOf(card);
              return (
                <article className="min-w-0" key={card.id}>
                  <button
                    type="button"
                    disabled={!openPhoto}
                    onClick={openPhoto}
                    className="tile-img w-full"
                    aria-label={`Enlarge ${card.name}, ${printingLine(card)}`}
                  >
                    <CardImage src={card.image} name={card.name} />
                  </button>
                  <h3 className="mt-1 text-sm font-semibold">{card.name}</h3>
                  <p className="my-0.5 text-xs text-muted-foreground">{printingLine(card)}</p>
                  <p className="my-1 text-xs">
                    {card.price === null
                      ? card.priceLabel
                      : `${formatMoney(card.price)} · ${card.priceLabel}`}
                  </p>
                  {canWrite ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {online ? "Got updates My list" : "Reconnect to mark Got"}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2">
                    {canWrite ? (
                      <Button
                        size="sm"
                        variant="default"
                        disabled={!online || busy !== null || !loaded}
                        onClick={() => void markGot(card)}
                      >
                        {busy === card.id ? "Saving…" : "Mark Got"}
                      </Button>
                    ) : null}
                    <Button size="sm" variant="ghost" onClick={() => removePin(card)}>
                      Unpin
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <TradeControls
            filters={chooserFilters}
            onChange={(next) => {
              setChooserFilters(next);
              setShow(PAGE);
            }}
          />
          <p className="my-3 text-sm text-muted-foreground max-lg:my-1.5" role="status">
            {pinned.length} of {TRADE_LIMIT} slots used
          </p>
          {failed ? <Button onClick={retry}>Couldn't load My list. Retry</Button> : null}
          {!loaded && !failed ? (
            <p className="hint">{online ? "Loading My list…" : "Reconnect to choose cards."}</p>
          ) : null}
          {loaded && !available.length ? <p className="hint">No wanted cards match these filters.</p> : null}
          <ul className="m-0 list-none divide-y divide-border p-0">
            {available.slice(0, show).map((card) => {
              const checked = active.some((item) => item.id === card.id);
              return (
                <li key={card.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <b className="text-sm">{card.name}</b>
                    <p className="m-0 text-xs text-muted-foreground">{printingLine(card)}</p>
                  </div>
                  <Button
                    variant={checked ? "default" : "secondary"}
                    size="sm"
                    aria-pressed={checked}
                    aria-label={`Pin ${card.name}, ${printingLine(card)}`}
                    onClick={() => togglePin(card)}
                  >
                    {checked ? "Pinned" : "Pin"}
                  </Button>
                </li>
              );
            })}
          </ul>
          {available.length > show ? (
            <Button className="mt-3" onClick={() => setShow(show + PAGE)}>
              Show more
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}

function TradeControls({
  filters,
  onChange,
}: {
  filters: TradeFilters;
  onChange: (next: TradeFilters) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <PokemonSearch
        wrapClassName="w-full sm:w-auto sm:flex-1"
        aria-label="Search Trade Night cards"
        placeholder="Search name, set, or number"
        value={filters.query}
        onValueChange={(query) => onChange({ ...filters, query })}
      />
      <Select
        aria-label="Card language"
        className="max-lg:w-auto max-lg:flex-1"
        value={filters.language}
        options={LANGUAGES}
        onChange={(language) => onChange({ ...filters, language })}
      />
      <Button
        aria-pressed={filters.underTwenty}
        variant={filters.underTwenty ? "default" : "secondary"}
        onClick={() => onChange({ ...filters, underTwenty: !filters.underTwenty })}
      >
        Under $20
      </Button>
    </div>
  );
}
