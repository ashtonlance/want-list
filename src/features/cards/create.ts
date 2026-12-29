import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { mergeDoc } from "~/data/docs";
import { docKeys } from "~/data/keys";
import { catalogQuery, type Catalog } from "~/features/catalog/catalog";
import { catalogIdentity } from "~/features/explore/live";
import { statusPatch, type PickCard } from "~/features/explore/picks";
import type { LiveCard } from "~/features/explore/tcgdex";
import { today } from "~/lib/format";
import { bigImage } from "~/lib/images";
import { useToast } from "~/ui/Toast";
import { cardDocId, useCardWrites, useCards } from "./api";
import { addToCollection, collectionCards } from "./collections";
import { parseCard } from "./parse";
import { usePriceCheck } from "./priceCheck";
import { tcgProductUrl } from "./links";
import { listLookup } from "~/features/explore/onList";
import { isGot } from "./pricing";
import { NO_ASK, type Card, type CardData, type CardPatch } from "./types";

type NewCardFields = Pick<CardData, "name"> & Partial<CardData>;

/** A new card with every field filled: anything not given gets its empty value. */
export function newCard(f: NewCardFields): CardData {
  return {
    number: "",
    variant: "",
    set: "",
    lang: "EN",
    note: "",
    addedAt: today(),
    ask: NO_ASK,
    deal: null,
    listing: null,
    dhUrl: null,
    img: null,
    imgSource: "",
    priority: false,
    status: "want",
    checkRequested: false,
    tcgProduct: null,
    noPrice: null,
    order: -Date.now(),
    collections: [],
    slots: {},
    owned: null,
    ...f,
  };
}

export const marketAsk = (amount: number | null, asOf: string) =>
  amount != null ? { kind: "market" as const, amount, source: "TCGplayer market", asOf } : NO_ASK;

const tcgListing = (pid: number) => ({ url: tcgProductUrl(pid), site: "TCGplayer", addedAt: today() });

export const findOnList = (cards: readonly Card[], d: Parameters<ReturnType<typeof listLookup>>[0]) =>
  listLookup(cards)(d);

/** Retain old row IDs, but never reuse an occupied ID for a different printing. */
export function printingId(
  cards: readonly Pick<Card, "id">[],
  base: string,
  product: string | number | null,
) {
  const id = cardDocId(base);
  if (!cards.some((c) => c.id === id)) return id;
  const prefix = cardDocId(String(product ?? "printing")).slice(0, 30) + "-" + id.slice(0, 75);
  let next = prefix;
  for (let n = 2; cards.some((c) => c.id === next); n++) next = prefix + "-" + String(n);
  return next;
}

export type WantOrGot = "want" | "got";

const addedMessage = (name: string, got: boolean, coll: string) =>
  coll
    ? got
      ? `Marked ${name} as got in ${coll}`
      : `Added ${name} to ${coll}`
    : got
      ? `Marked ${name} as got`
      : `Added ${name} to your list`;

/** Adds cards from Explore and Binders. A card already on the list is updated instead of added twice. */
export function useAddCards() {
  const qc = useQueryClient();
  const { cards } = useCards();
  const { save, create } = useCardWrites();
  const checkPrice = usePriceCheck();
  const { toast } = useToast();

  const slotIn = useCallback((coll: string) => collectionCards(cards, coll).length, [cards]);

  /** Puts an existing card in a collection and marks it owned if asked. */
  const updateExisting = useCallback(
    async (c: Card, got: boolean, coll: string) => {
      let patch: CardPatch = {};
      if (coll && !c.collections.includes(coll)) patch = addToCollection(c, coll, slotIn(coll));
      if (got && !isGot(c)) patch = { ...patch, status: "got" };
      return Object.keys(patch).length ? save(c, patch, undefined, true) : true;
    },
    [save, slotIn],
  );

  /** Adds a card, then runs the price check in the background if it came without a price. */
  const createPriced = useCallback(
    async (id: string, data: CardData): Promise<boolean> => {
      const ok = await create(id, data);
      if (ok && data.lang !== "CN" && data.ask?.amount == null)
        void checkPrice(parseCard(id, data)).catch(() => undefined);
      return ok;
    },
    [create, checkPrice],
  );

  const inColl = useCallback(
    (coll: string) => (coll ? { collections: [coll], slots: { [coll]: slotIn(coll) } } : {}),
    [slotIn],
  );

  const fromPick = useCallback(
    async (p: PickCard, want: WantOrGot, coll: string): Promise<boolean> => {
      const got = want === "got";
      const id = printingId(cards, [p.name, p.set, p.number].join(" "), p.gemCard?.id ?? p.tcgProduct);
      const existing = findOnList(cards, p.gemCard ?? { ...p, pid: p.tcgProduct, jp: p.lang === "JP" });
      const ok = existing
        ? await updateExisting(existing, got, coll)
        : await createPriced(
            id,
            newCard({
              name: p.name,
              number: p.number,
              set: p.set,
              lang: p.lang,
              ask: marketAsk(p.market, p.priceAsOf),
              listing: p.tcgProduct ? tcgListing(p.tcgProduct) : null,
              img: p.img,
              variant: p.gemCard ? p.rarity + " · " + p.gemCard.gem.finish : "",
              imgSource: p.gemCard
                ? p.img?.includes("pikapanda.nl/")
                  ? "pikapanda"
                  : "tcgguy"
                : p.tcgProduct
                  ? "tcgplayer"
                  : "tcgdex",
              status: got ? "got" : "want",
              tcgProduct: p.tcgProduct ?? null,
              ...inColl(coll),
            }),
          );
      if (!ok) {
        toast("Couldn't add it. Try again.");
        return false;
      }
      try {
        await mergeDoc("discover", p.id, statusPatch(p, got ? "owned" : "added"));
        void qc.invalidateQueries({ queryKey: docKeys.discover });
      } catch {
        /* the card is on the list; the pick catches up on the next sync */
      }
      toast(addedMessage(p.name, got, coll));
      return true;
    },
    [cards, createPriced, updateExisting, inColl, qc, toast],
  );

  const catalogSoon = useCallback(async (): Promise<Catalog | undefined> => {
    const fetching = qc.query(catalogQuery);
    const timeout = new Promise<undefined>((r) => setTimeout(() => r(undefined), 5000));
    return Promise.race([fetching, timeout]).catch(() => undefined);
  }, [qc]);

  const fromLive = useCallback(
    async (d: LiveCard, want: WantOrGot, coll: string): Promise<boolean> => {
      const got = want === "got";
      const who = catalogIdentity(d.pid != null ? await catalogSoon() : undefined, d);
      const id = printingId(cards, [who.name, who.set, who.number].join(" "), d.pid ?? d.id);
      const existing = findOnList(cards, d);
      const ok = existing
        ? await updateExisting(existing, got, coll)
        : await createPriced(
            id,
            newCard({
              name: who.name,
              number: who.number,
              set: who.set,
              lang: d.gem ? "CN" : who.jp ? "JP" : "EN",
              variant: d.gem ? `${d.rarity} · ${d.gem.finish}` : "",
              ask: marketAsk(d.market, d.upd || today()),
              listing: d.pid ? tcgListing(d.pid) : null,
              img: d.pid || !d.img ? null : bigImage(d.img),
              imgSource: d.gem
                ? d.img?.includes("pikapanda.nl/")
                  ? "pikapanda"
                  : "tcgguy"
                : d.pid
                  ? "tcgplayer"
                  : "tcgdex",
              status: got ? "got" : "want",
              tcgProduct: d.pid,
              ...inColl(coll),
            }),
          );
      if (!ok) {
        toast("Couldn't add it. Try again.");
        return false;
      }
      toast(addedMessage(d.name, got, coll));
      return true;
    },
    [cards, createPriced, updateExisting, inColl, catalogSoon, toast],
  );

  return { fromPick, fromLive, updateExisting, create, slotIn };
}
