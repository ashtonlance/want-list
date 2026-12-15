import { expect, it } from "vitest";
import { parseCatalog } from "~/features/catalog/catalog";
import { DEFAULT_LIVE_UI } from "~/features/explore/state";
import { combineFeed, feedUpcoming, parseUpcoming, upcomingId, type UpcomingRow } from "./model";

const cat = parseCatalog({
  sets: [["Flowing Fists", 0, "2027-02-06"]],
  cards: [
    [1, "Hawlucha", 0, "87"],
    [2, "Pikachu", 0, "4"],
  ],
});
const lucario: UpcomingRow = {
  id: "leak1",
  name: "Mega Lucario Z ex",
  set: "Flowing Fists",
  number: "111/080",
  lang: "EN",
  image: "",
  source: "",
  published: "2026-12-14",
};

it("mixes unofficial and official cards in the same feed and respects search, sort and filters", () => {
  expect(combineFeed(cat, [0, 1], feedUpcoming([lucario], cat, DEFAULT_LIVE_UI, ""), "new")).toEqual([
    lucario,
    0,
    1,
  ]);
  expect(combineFeed(cat, [0, 1], [lucario], "name")).toEqual([0, lucario, 1]);
  expect(feedUpcoming([lucario], cat, DEFAULT_LIVE_UI, "flowing lucario 111")).toEqual([lucario]);
  expect(feedUpcoming([lucario], cat, DEFAULT_LIVE_UI, "gengar")).toEqual([]);
  expect(feedUpcoming([lucario], cat, { ...DEFAULT_LIVE_UI, feedPrice: "u5" }, "")).toEqual([]);
  expect(feedUpcoming([lucario], cat, { ...DEFAULT_LIVE_UI, lang: "jp" }, "")).toEqual([]);
  expect(feedUpcoming([lucario], cat, { ...DEFAULT_LIVE_UI, era: "soon" }, "")).toEqual([lucario]);
});

it("keeps separate printings and hides a preview once its exact card is in the catalog", () => {
  const promoted: UpcomingRow = { ...lucario, id: "leak2", number: "087/080", name: "Hawlucha" };
  expect(feedUpcoming([lucario, promoted], cat, DEFAULT_LIVE_UI, "")).toEqual([lucario]);
  expect(upcomingId(lucario)).not.toEqual(upcomingId({ ...lucario, number: "092/080" }));
  expect(parseUpcoming([{ id: "binder:123", data: { ...lucario, kind: "upcoming-card" } }])).toEqual([]);
});
