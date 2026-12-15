import type { LiveSearch } from "./search";
import { includesLanguage, setLang } from "./browseSets";
import type { LiveUi } from "./state";
import type { FeedLang } from "~/features/catalog/feed";

export function resolveBrowseUi(saved: LiveUi, search: LiveSearch, set: string): LiveUi {
  const lang = setLang(set);
  return {
    ...saved,
    lang: search.lang ?? (lang && !includesLanguage(saved.lang, lang === "jp") ? lang : saved.lang),
    feedSort: search.order ?? (set ? "number" : saved.feedSort),
    look: search.look ?? saved.look,
    era: search.era ?? saved.era,
    feedPrice: search.price ?? saved.feedPrice,
    rarity: search.rarity ?? saved.rarity,
  };
}

export const browseParams = (ui: LiveUi): LiveSearch => ({
  lang: ui.lang,
  order: ui.feedSort,
  look: ui.look,
  era: ui.era,
  price: ui.feedPrice,
  rarity: ui.rarity,
});

/** Selecting a set leaves the upcoming-only rail without dropping other filters. */
export const setSelection = (key: string | undefined, era: LiveUi["era"]): LiveSearch => ({
  set: key || undefined,
  order: key ? "number" : "new",
  era: era === "soon" ? "any" : era,
});

export const setAfterSwitch = (set: string, lang: FeedLang) => {
  const current = setLang(set);
  return current && includesLanguage(lang, current === "jp") ? set : undefined;
};
