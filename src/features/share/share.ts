import { ebayBuyNowUrl, tcgProductUrl, tcgSearchUrl } from "~/features/cards/links";
import { isGot, isManual, pidOf } from "~/features/cards/pricing";
import type { Card } from "~/features/cards/types";

export const GIFT_BUDGETS = [null, 10, 25, 50] as const;
export type GiftBudget = (typeof GIFT_BUDGETS)[number];

interface GiftPrice {
  amount: number;
  label: "Shipped deal" | "Market estimate" | "List estimate" | "Asking price";
}

function validAmount(amount: number | null | undefined): amount is number {
  return typeof amount === "number" && Number.isFinite(amount) && amount > 0;
}

function shippedDeal(c: Card): { amount: number; url: string } | null {
  const deal = c.deal;
  return deal && validAmount(deal.total) && /^https?:\/\//i.test(deal.url)
    ? { amount: deal.total, url: deal.url }
    : null;
}

/** Only count a shipped deal when the recipient can actually open its listing. */
export function giftPrice(c: Card): GiftPrice | null {
  const deal = shippedDeal(c);
  if (deal) return { amount: deal.amount, label: "Shipped deal" };
  const market = c.tcg?.market;
  if (validAmount(market)) return { amount: market, label: "Market estimate" };
  const ask = c.ask;
  if (!ask || !validAmount(ask.amount)) return null;
  if (ask.kind === "market") return { amount: ask.amount, label: "Market estimate" };
  if (ask.kind === "ask") return { amount: ask.amount, label: "Asking price" };
  return isManual(ask) ? { amount: ask.amount, label: "List estimate" } : null;
}

/** Priced cards only under a cap; a missing price never counts as free. */
export function withinBudget(cards: readonly Card[], budget: GiftBudget): readonly Card[] {
  if (budget == null) return cards;
  return cards.filter((card) => {
    const p = giftPrice(card);
    return p != null && Math.round(p.amount * 100) <= budget * 100;
  });
}

const byPrice = (a: Card, b: Card): number =>
  (giftPrice(a)?.amount ?? Infinity) - (giftPrice(b)?.amount ?? Infinity) || a.name.localeCompare(b.name);

/** Cards still wanted, optionally in one collection, with the cheapest priority picks first. */
export function sharedList(cards: readonly Card[], coll: string | null) {
  const want = cards.filter((c) => !isGot(c) && (!coll || c.collections.includes(coll)));
  return {
    top: want.filter((c) => c.priority).sort(byPrice),
    rest: want.filter((c) => !c.priority).sort(byPrice),
    count: want.length,
  };
}

export function shareUrl(origin: string, base: string, coll: string | null): string {
  const root = origin + (base.endsWith("/") ? base : base + "/");
  return root + "share/" + (coll ? "?c=" + encodeURIComponent(coll) : "");
}

export function printingOf(c: Pick<Card, "variant" | "tcg">): string {
  return c.variant.trim() || c.tcg?.sub.trim() || "";
}

export function buyUrl(c: Card): string {
  const deal = shippedDeal(c);
  if (deal) return deal.url;
  if (c.lang === "CN") return ebayBuyNowUrl(`Simplified Chinese ${c.name} ${c.set} ${c.number}`);
  const pid = pidOf(c);
  return pid
    ? tcgProductUrl(pid)
    : tcgSearchUrl([c.name, c.number, c.set, c.variant].filter(Boolean).join(" "), c.lang === "JP");
}
