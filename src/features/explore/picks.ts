import type { PriceFile } from "~/features/cards/prices";
import { pickSub } from "~/features/cards/pricing";
import type { Card } from "~/features/cards/types";
import { today } from "~/lib/format";
import { num, oneOf, str, strish, type JsonRecord } from "~/lib/json";
import { tcgImage } from "~/lib/images";
import { sameName, tidyRarity } from "~/features/catalog/names";
import { listLookup } from "./onList";
import { GOT, listMark } from "./display";
import type { LiveCard } from "./tcgdex";

import type { GemCard } from "./gems/catalog";
export type Feedback = "price" | "style" | "skip" | "more";
export type PickStatus = "new" | "passed" | "added" | "owned";

/** A card Claude suggested for a collection, from the discover table. */
export interface PickCard {
  id: string;
  name: string;
  set: string;
  number: string;
  lang: "EN" | "JP" | "CN";
  feedback?: Feedback;
  feedbackAt?: string;
  gemCard?: GemCard;
  release?: string;
  preview?: boolean;
  score?: number;
  revealId?: string;
  /** The collection it was picked for, or WILDCARDS. */
  coll: string;
  status: PickStatus;
  batch: number;
  rank: number;
  tcgdexId: string | null;
  tcgProduct: number | null;
  img: string | null;
  market: number | null;
  priceAsOf: string;
  /** True when the price came from TCGdex just now rather than the daily sync. */
  live: boolean;
  rarity: string;
  illustrator: string;
  reason: string;
  /** True for a refill pick worked out from the catalog and not saved yet. */
  auto: boolean;
}

export const WILDCARDS = "Wildcards";

export function parsePick(id: string, d: JsonRecord, gem?: GemCard): PickCard {
  const product = num(d.tcgProduct) ?? (str(d.tcgProduct) ? Number(d.tcgProduct) : null);
  return {
    id,
    name: str(d.name) ?? "",
    set: str(d.set) ?? "",
    number: strish(d.number) ?? "",
    feedback: oneOf(d.feedback, ["price", "style", "skip", "more"] as const),
    feedbackAt: str(d.feedbackAt),
    gemCard: gem,
    lang: gem ? "CN" : d.lang === "JP" ? "JP" : "EN",
    coll: str(d.coll) ?? WILDCARDS,
    status: oneOf(d.status, ["new", "passed", "added", "owned"] as const) ?? "new",
    batch: num(d.batch) ?? 1,
    rank: num(d.rank) ?? 0,
    tcgdexId: str(d.tcgdexId) || null,
    tcgProduct: product != null && Number.isFinite(product) ? product : null,
    img: str(d.img) || null,
    market: num(d.market) ?? null,
    priceAsOf: str(d.priceAsOf) ?? "",
    live: false,
    rarity: tidyRarity(str(d.rarity) ?? ""),
    illustrator: str(d.illustrator) ?? "",
    reason: str(d.reason) ?? "",
    auto: false,
  };
}

/**
 * The discover table patch that sets a pick's status. A refill pick isn't saved yet, so it's written
 * whole; once saved it stays put and the refill moves on to the next card.
 */
export function statusPatch(p: PickCard, status: PickStatus): JsonRecord {
  if (!p.auto) return { status };
  return {
    illustrator: p.illustrator,
    ...(p.gemCard ? { gemId: p.gemCard.id, finish: p.gemCard.gem.finish } : {}),
    name: p.name,
    set: p.set,
    number: p.number,
    lang: p.lang,
    coll: p.coll,
    status,
    batch: p.batch,
    rank: p.rank,
    tcgProduct: p.tcgProduct,
    market: p.market,
    priceAsOf: p.priceAsOf,
    rarity: p.rarity,
    reason: p.reason,
  };
}

export function withSyncedPrice(p: PickCard, prices: PriceFile | null | undefined): PickCard {
  const subs = prices && p.tcgProduct ? prices.items[String(p.tcgProduct)] : undefined;
  const sp = subs ? pickSub(subs, "") : null;
  return sp?.market != null && sp.market > 0 && prices?.asOf && (!p.priceAsOf || prices.asOf >= p.priceAsOf)
    ? { ...p, market: sp.market, priceAsOf: prices.asOf, live: false }
    : p;
}

/** Fills a pick from live TCGdex data, keeping whichever price is fresher: the synced one or the live one. */
export function withLive(p: PickCard, d: LiveCard | undefined): PickCard {
  if (!d) return p;
  const out = { ...p };
  const upd = d.upd || today();
  if (d.market != null && (p.market == null || !p.priceAsOf || upd >= p.priceAsOf)) {
    out.market = d.market;
    out.priceAsOf = upd;
    out.live = true;
  }
  if (!out.rarity && d.rarity) out.rarity = d.rarity;
  if (!out.illustrator && d.illustrator) out.illustrator = d.illustrator;
  return out;
}

const byPrinting = new WeakMap<readonly Card[], ReturnType<typeof listLookup>>();
export function pickListCard(cards: readonly Card[], p: PickCard): Card | null {
  let index = byPrinting.get(cards);
  if (!index) {
    index = listLookup(cards);
    byPrinting.set(cards, index);
  }
  return index(p.gemCard ?? { ...p, pid: p.tcgProduct, jp: p.lang === "JP" });
}
/** Whether the list already has this card. */
export const pickOnList = (cards: readonly Card[], p: PickCard): boolean => pickListCard(cards, p) !== null;

export const isPickAdded = (cards: readonly Card[], p: PickCard): boolean =>
  p.status === "added" || p.status === "owned" || pickOnList(cards, p);

/** "Got it" or "On your list" for a pick already taken, going by the list card when there is one. */
export function pickMark(cards: readonly Card[], p: PickCard): string | undefined {
  const card = pickListCard(cards, p);
  if (card) return listMark(card);
  return p.status === "owned" ? GOT : p.status === "added" ? "On your list" : undefined;
}

export const pickImage = (p: PickCard, live: LiveCard | undefined): string | null =>
  p.gemCard?.img ??
  (p.img?.startsWith("https://") ? p.img : null) ??
  live?.img ??
  (p.tcgProduct ? tcgImage(p.tcgProduct) : null);

/** A pick's reason without the " · rarity" it ends in, however that rarity is spelled. */
export function reasonWithoutRarity(reason: string, rarity: string): string {
  const at = reason.lastIndexOf(" · ");
  return rarity && at >= 0 && sameName(reason.slice(at + 3), rarity) ? reason.slice(0, at) : reason;
}
