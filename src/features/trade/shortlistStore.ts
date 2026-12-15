import { createStore } from "~/lib/store";
import { storage } from "~/lib/storage";
import { parseShortlist, type TradeCard } from "./shortlist";

const KEY = "wl-trade-shortlist:v1";
export const tradeShortlist = createStore<TradeCard[]>(parseShortlist(storage.get(KEY)));

/** Confirm persistence before telling the collector the shortlist is ready for the next visit. */
export function updateTradeShortlist(update: (cards: TradeCard[]) => TradeCard[]): boolean {
  const next = update(tradeShortlist.get());
  const serialized = JSON.stringify(next);
  storage.set(KEY, serialized);
  tradeShortlist.set(next);
  return storage.get(KEY) === serialized;
}
