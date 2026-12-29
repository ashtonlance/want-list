import { usePack } from "./usePack";
import { faceKey } from "./pack";
import { useBinders } from "../binders/useBinders";
import { allCollections } from "../cards/collections";
import { useMemo, useState } from "react";
import { Button } from "~/components/ui/button";
import { useAuth } from "~/features/auth/AuthProvider";
import { useCards, useCardWrites } from "~/features/cards/api";
import { isGot, pidOf } from "~/features/cards/pricing";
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
  const pack = usePack(pinned);
  const [temporary, setTemporary] = useState(false);
  const [scope, chooseScope] = useState("");
  const { binders } = useBinders();
  const options = useMemo(
    () => [
      { value: "", label: "All wanted cards" },
      ...allCollections(cards)
        .filter((c) => c.total > c.got)
        .map((c) => ({ value: "c:" + c.name, label: "Collection · " + c.name })),
      ...binders.map((b) => ({ value: "b:" + b.id, label: "Binder · " + b.name })),
      ...[...new Set(cards.filter((c) => !isGot(c)).map((c) => c.set))]
        .filter(Boolean)
        .sort()
        .map((s) => ({ value: "s:" + s, label: "Set · " + s })),
    ],
    [binders, cards],
  );
  const scoped = useMemo(() => {
    const binder = binders.find((b) => "b:" + b.id === scope);
    const ids = new Set(binder?.slots.flatMap((slot) => (slot?.k === "c" ? [slot.id] : [])));
    const products = new Set(binder?.slots.flatMap((slot) => (slot?.k === "w" ? [slot.pid] : [])));
    return cards.filter(
      (c) =>
        !isGot(c) &&
        (!scope ||
          c.collections.some((n) => "c:" + n === scope) ||
          "s:" + c.set === scope ||
          ids.has(c.id) ||
          products.has(pidOf(c) ?? -1)),
    );
  }, [cards, scope, binders]);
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
  const visible = useMemo(
    () =>
      filterTradeCards(active, filters).map((c) => {
        const image = pack.faces.get(faceKey(c));
        return image ? { ...c, image } : c;
      }),
    [active, filters, pack.faces],
  );
  const photoOf = usePhotoGrid(visible, photo);
  const available = useMemo(
    () =>
      adding
        ? filterTradeCards(scoped.map(toTradeCard), chooserFilters).sort(
            (a, b) => a.name.localeCompare(b.name) || a.set.localeCompare(b.set),
          )
        : [],
    [adding, scoped, chooserFilters],
  );

  function reportStorage(saved: boolean) {
    setTemporary(!saved);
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
    if (saved) setTemporary(false);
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
              : "Pins stay on this device. Prepare images before leaving home."}
          </p>
        </div>
        <Button variant={adding ? "default" : "secondary"} onClick={() => setAdding(!adding)}>
          {adding ? `Done · ${active.length} pinned` : "Choose cards"}
        </Button>
      </div>
      {!adding ? (
        <>
          {temporary ? (
            <p role="alert">Only available this session. Pins could not be saved on this device.</p>
          ) : null}
          {pinned.length && !temporary ? (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-secondary p-3 text-sm">
              <span role="status">
                {pack.progress === null
                  ? `${pack.ready}/${pinned.length} images saved on device`
                  : `Checking ${pack.progress}/${pinned.length}…`}
              </span>
              {online ? (
                <Button
                  size="sm"
                  variant="default"
                  onClick={() => (pack.progress === null ? void pack.start() : pack.cancel())}
                >
                  {pack.progress !== null
                    ? "Cancel"
                    : pack.ready === pinned.length
                      ? "Check images"
                      : "Prepare offline"}
                </Button>
              ) : null}
              {pack.error ? <span>Couldn’t verify device storage. Keep the card numbers handy.</span> : null}
            </div>
          ) : null}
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
                  <p className="my-1 text-xs text-muted-foreground">
                    {card.image?.startsWith("blob:")
                      ? "Image saved"
                      : online
                        ? "Image not prepared"
                        : "Use printing details"}
                  </p>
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
          <Select
            className="mb-2 w-full"
            aria-label="Choose wanted cards from"
            options={options}
            value={scope}
            onChange={(v) => {
              chooseScope(v);
              setShow(PAGE);
            }}
          />
          <TradeControls
            filters={chooserFilters}
            onChange={(next) => {
              setChooserFilters(next);
              setShow(PAGE);
            }}
          />
          <p className="my-3 text-sm text-muted-foreground max-lg:my-1.5" role="status">
            {pinned.length} of {TRADE_LIMIT} slots used · {available.length} wanted
            {scope ? " · Review and pin individual printings" : ""}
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
                  <span className="relative block aspect-[5/7] w-14 shrink-0 overflow-hidden rounded-md">
                    <CardImage src={card.image} name={card.name} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <b className="text-sm">{card.name}</b>
                    <p className="m-0 text-xs text-muted-foreground">{printingLine(card)}</p>
                    <p className="m-0 text-xs font-semibold">
                      {card.price ? formatMoney(card.price) + " · " : ""}
                      {card.priceLabel}
                    </p>
                  </div>
                  <Button
                    variant={checked ? "default" : "secondary"}
                    size="sm"
                    className="min-w-16 min-h-11 px-2"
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
