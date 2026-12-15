import { expect, it } from "vitest";
import { browseSetKey, parseCatalog } from "~/features/catalog/catalog";
import { feedRows } from "~/features/catalog/feed";
import {
  combineFeed,
  feedUpcoming,
  hasMatchingPreviewImage,
  type UpcomingRow,
} from "~/features/upcoming/model";
import { browseSets, legacyBrowseSet } from "./browseSets";
import { browseParams, resolveBrowseUi, setAfterSwitch, setSelection } from "./browseState";
import { exactSetArtwork } from "./setArtwork";
import { validateLiveSearch } from "./search";
import { DEFAULT_LIVE_UI } from "./state";

const aura = browseSetKey("Aura Seeker", true);
const fists = browseSetKey("Flowing Fists", false);
const catalog = parseCatalog({
  sets: [
    ["English set", 0, "2025-01-03"],
    ["Aura Seeker", 1, "2026-11-27"],
    ["Japanese promos", 1, ""],
  ],
  cards: [
    [123, "Blastoise", 0, "1", 0, 2],
    [234, "Blastoise", 1, "081", 0, 0],
    [345, "Blastoise", 1, "016", 0, 2],
    [456, "Blastoise", 2, "081", 0, 5],
  ],
  rarities: ["Illustration Rare"],
  upcoming: [["Flowing Fists", 0, "2099-02-06"]],
});

it("browses released Japanese sets alongside announced English sets without losing set identity", () => {
  const sets = browseSets(catalog);
  expect(sets.get(aura)).toMatchObject({ name: "Aura Seeker", count: 2, jp: true, released: true });
  expect(sets.get(fists)).toMatchObject({ count: 0, jp: false, released: false });
  expect(legacyBrowseSet(sets, "English set")?.key).toBe("en:english set");
  expect(legacyBrowseSet(sets, "Aura Seeker")).toBeUndefined();
});

it("layers search, set, language, sort and price in the same feed", () => {
  const base = { lang: "jp", sort: "number", cap: 0, q: "Blastoise", set: aura } as const;
  expect(feedRows(catalog, base)).toEqual([1, 2]);
  expect(feedRows(catalog, { ...base, sort: "number-asc" })).toEqual([2, 1]);
  expect(feedRows(catalog, { ...base, cap: 3 })).toEqual([2]);
  expect(feedRows(catalog, { ...base, unpriced: true })).toEqual([1]);
  expect(feedRows(catalog, { ...base, lang: "en" })).toEqual([]);
  expect(feedRows(catalog, { ...base, set: "jp:japanese promos" })).toEqual([3]);
  expect(feedRows(catalog, { ...base, q: "Ninetales" })).toEqual([]);
});

it("reopens a copy of a view independently of saved language and filters", () => {
  const params = validateLiveSearch({
    set: aura,
    lang: "jp",
    q: "Blastoise",
    order: "number",
    era: "released",
    price: "unpriced",
    look: "any",
    rarity: "",
  });
  const saved = { ...DEFAULT_LIVE_UI, rarity: "Promo", feedPrice: "u5" as const };
  const opened = resolveBrowseUi(saved, params, aura);
  expect(browseParams(opened)).toMatchObject({
    lang: "jp",
    rarity: "",
    order: "number",
    price: "unpriced",
    era: "released",
  });
  expect(resolveBrowseUi(saved, { set: aura }, aura)).toMatchObject({ lang: "jp", feedSort: "number" });
  expect(resolveBrowseUi(saved, validateLiveSearch({ set: aura, order: "number-asc" }), aura).feedSort).toBe(
    "number-asc",
  );
  expect(setAfterSwitch(aura, "both")).toBe(aura);
  expect(setAfterSwitch(aura, "en")).toBeUndefined();
});

it("keeps labeled upcoming cards under their own set and unpriced status", () => {
  const preview: UpcomingRow = {
    id: "test",
    published: "",
    name: "Regigigas",
    set: "Flowing Fists",
    lang: "EN",
    number: "091/080",
    image: "",
    source: "",
  };
  const ui = { ...DEFAULT_LIVE_UI, feedPrice: "unpriced" as const };
  expect(feedUpcoming([preview], catalog, ui, "Regigigas", fists)).toEqual([preview]);
  expect(feedUpcoming([preview], catalog, { ...ui, feedPrice: "u5" }, "Regigigas", fists)).toEqual([]);
  expect(feedUpcoming([preview], catalog, ui, "Regigigas", aura)).toEqual([]);
});

it("retains exact former set artwork without assigning it across languages or foil variants", () => {
  const image = "https://assets.tcgdex.net/en/test/card";
  const briefs = [{ id: "test-1", localId: "001", name: "Blastoise", image }];
  expect([...exactSetArtwork(catalog, "en:english set", briefs)]).toEqual([[123, image + "/low.webp"]]);
  expect(exactSetArtwork(catalog, aura, briefs).size).toBe(0);
  expect(exactSetArtwork(catalog, "en:english set", [...briefs, ...briefs]).size).toBe(0);
});

it("rejects a Japanese catalog scan even if it was entered as English", () => {
  const row: UpcomingRow = {
    id: "trial",
    published: "",
    name: "Blastoise",
    set: "Flowing Fists",
    number: "083/080",
    lang: "EN",
    imageLang: "EN",
    image: "https://tcgplayer-cdn.tcgplayer.com/product/234_400w.jpg",
    source: "",
  };
  expect(hasMatchingPreviewImage(row, catalog)).toBe(false);
});

it("interleaves real English and Japanese releases and sends placeholder dates to the end", () => {
  const sets = browseSets(
    parseCatalog({
      sets: [
        ["Delta Reign", 0, "2026-11-06"],
        ["30th Celebration", 0, "2026-09-16"],
        ["Alternate Art Promos", 0, "2026-11-21"],
        ["EX Trainer Kit", 0, "2026-11-21"],
        ["Aura Seeker", 1, "2026-11-27"],
        ["Older Japanese set", 1, "2026-09-16"],
        ["Japanese promos", 1, ""],
      ],
      cards: [],
    }),
  );
  expect([...sets.values()].map((s) => [s.name, s.date])).toEqual([
    ["Aura Seeker", "2026-11-27"],
    ["Delta Reign", "2026-11-06"],
    ["30th Celebration", "2026-09-16"],
    ["Older Japanese set", "2026-09-16"],
    ["Alternate Art Promos", ""],
    ["EX Trainer Kit", ""],
    ["Japanese promos", ""],
  ]);
});

it("uses the same collector-number order for official cards and eligible previews", () => {
  const preview: UpcomingRow = {
    id: "preview",
    published: "",
    name: "Sample",
    set: "Aura Seeker",
    number: "070/078",
    lang: "JP",
    image: "",
    source: "",
  };
  expect(combineFeed(catalog, [1, 2], [preview], "number")).toEqual([1, preview, 2]);
  expect(combineFeed(catalog, [2, 1], [preview], "number-asc")).toEqual([2, preview, 1]);
});

it("leaves the upcoming-only filter when selecting a set and still shows its cards", () => {
  const browse = validateLiveSearch({ lang: "both", era: "soon", q: "Blastoise" });
  const upcoming = resolveBrowseUi(DEFAULT_LIVE_UI, browse, "");
  expect(upcoming.era).toBe("soon");

  const announced = { ...browse, ...browseParams(upcoming), ...setSelection(fists, upcoming.era) };
  expect(announced).toMatchObject({ set: fists, era: "any", order: "number" });
  expect(browseSets(catalog).get(fists)?.released).toBe(false);

  // Old URLs may still have the leaked filter attached to a set.
  const stale = resolveBrowseUi(DEFAULT_LIVE_UI, { ...announced, era: "soon" }, fists);
  const released = { ...announced, ...browseParams(stale), ...setSelection(aura, stale.era) };
  expect(released).toMatchObject({ set: aura, lang: "both", era: "any", q: "Blastoise" });
  const ui = resolveBrowseUi({ ...DEFAULT_LIVE_UI, era: "soon" }, released, aura);
  expect(
    feedRows(catalog, { lang: ui.lang, sort: ui.feedSort, era: ui.era, cap: 0, q: released.q, set: aura }),
  ).toEqual([1, 2]);
  expect(setSelection(undefined, "soon")).toEqual({ set: undefined, order: "new", era: "any" });
  expect(setSelection(aura, "2020s").era).toBe("2020s");
});
