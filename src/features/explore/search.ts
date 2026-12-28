import { FEED_PRICE_OPTIONS, type FeedLang, type FeedPrice, type FeedSort } from "~/features/catalog/feed";
import { FEED_ERA_OPTIONS, type Era } from "~/features/catalog/era";
import { LOOK_OPTIONS, type Look } from "~/features/catalog/looks";
import { packs } from "./gems/packs";
import { oneOf, str, strish } from "~/lib/json";

/** Explore's live view: a search, a set, or (neither) every card. */
export interface LiveSearch {
  gems?: string;
  finish?: string;
  artist?: string;
  q?: string;
  set?: string;
  lang?: FeedLang;
  order?: FeedSort;
  era?: Era;
  price?: FeedPrice;
  look?: Look;
  rarity?: string;
}

/** Explore's picks: a collection's tab (or every pick) and an artist filter. */
export interface PicksSearch {
  coll?: string;
  artist?: string;
}

/** The "All picks" tab. */
export const ALL_PICKS = "__all";

export const validateLiveSearch = (s: Record<string, unknown>): LiveSearch => ({
  artist: str(s.artist)?.trim() || undefined,
  gems: oneOf(s.gems, ["all", ...packs.map((p) => p.code)]),
  finish: s.gems ? str(s.finish)?.slice(0, 32) : undefined,
  q: (s.gems ? strish(s.q) : str(s.q)) || undefined,
  set: str(s.set) || undefined,
  lang: oneOf(s.lang, ["en", "jp", "both"]),
  order: oneOf(s.order, ["new", "old", "rare", "high", "low", "name", "number", "number-asc"]),
  era: oneOf(
    s.era,
    FEED_ERA_OPTIONS.map((o) => o.value),
  ),
  price: oneOf(
    s.price,
    FEED_PRICE_OPTIONS.map((o) => o.value),
  ),
  look: oneOf(
    s.look,
    LOOK_OPTIONS.map((o) => o.value),
  ),
  rarity: str(s.rarity)?.slice(0, 100),
});

export const validatePicksSearch = (s: Record<string, unknown>): PicksSearch => ({
  coll: str(s.coll) || undefined,
  artist: str(s.artist) || undefined,
});
