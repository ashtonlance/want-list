import { shortPrice, priceOf, pidOf } from "~/features/cards/pricing";
import type { Card, Lang } from "~/features/cards/types";
import { cardImageSrc } from "~/features/cards/image";
import { numberTag, textMatcher } from "~/lib/textSearch";

export const TRADE_LIMIT = 40;

export interface TradeCard {
  id: string;
  name: string;
  set: string;
  number: string;
  variant: string;
  identityVariant: string;
  lang: Lang;
  image: string | null;
  price: number | null;
  priceLabel: string;
  product: number | null;
}

export interface TradeFilters {
  query: string;
  language: Lang | "all";
  underTwenty: boolean;
}

export function toTradeCard(card: Card): TradeCard {
  const price = priceOf(card);
  const priced = price !== null && Number.isFinite(price) && price > 0;
  return {
    id: card.id,
    name: card.name,
    set: card.set,
    number: card.number,
    variant: card.variant || card.tcg?.sub || "",
    identityVariant: card.variant,
    lang: card.lang,
    image: cardImageSrc(card),
    price: priced ? price : null,
    priceLabel: (priced ? shortPrice(card)?.label : null) ?? "No price yet",
    product: pidOf(card),
  };
}

// Match the saved printing, not just a document ID that could have been edited in place.
export function samePrinting(now: Card, saved: TradeCard): boolean {
  return (
    now.id === saved.id &&
    now.name === saved.name &&
    now.set === saved.set &&
    now.number === saved.number &&
    now.lang === saved.lang &&
    now.variant === saved.identityVariant &&
    (saved.product == null || pidOf(now) === saved.product)
  );
}

export function printingLine(card: TradeCard): string {
  return [card.lang, card.set, card.number ? "#" + card.number.replace(/^#/, "") : "", card.variant]
    .filter(Boolean)
    .join(" · ");
}

export function filterTradeCards(cards: readonly TradeCard[], filters: TradeFilters): TradeCard[] {
  const match = textMatcher(filters.query);
  return cards.filter(
    (card) =>
      (filters.language === "all" || card.lang === filters.language) &&
      (!filters.underTwenty || (card.price !== null && card.price > 0 && card.price < 20)) &&
      (!match ||
        match(
          [
            card.name,
            card.set,
            card.variant,
            card.lang,
            card.lang === "CN" ? "simplified chinese" : card.lang === "JP" ? "japanese" : "english",
            numberTag(card.number),
          ]
            .join(" ")
            .toLowerCase(),
        )),
  );
}

const strings = ["id", "name", "set", "number", "variant", "identityVariant", "priceLabel"] as const;
function validCard(value: unknown): value is TradeCard {
  if (value === null || typeof value !== "object") return false;
  const v = value as Partial<TradeCard>;
  return (
    strings.every((k) => typeof v[k] === "string") &&
    !!v.id &&
    (v.lang === "EN" || v.lang === "JP" || v.lang === "CN") &&
    (v.image === null || (typeof v.image === "string" && /^https?:\/\//.test(v.image))) &&
    (v.price === null || (typeof v.price === "number" && Number.isFinite(v.price) && v.price >= 0)) &&
    (v.product === null || (typeof v.product === "number" && Number.isSafeInteger(v.product)))
  );
}

export function parseShortlist(raw: string | null): TradeCard[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    const seen = new Set<string>();
    return (data as unknown[])
      .filter(validCard)
      .filter((card) => {
        if (seen.has(card.id)) return false;
        seen.add(card.id);
        return true;
      })
      .slice(0, TRADE_LIMIT);
  } catch {
    return [];
  }
}
