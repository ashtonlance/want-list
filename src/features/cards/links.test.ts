import { expect, it } from "vitest";
import { buyUrl } from "~/features/share/share";
import { testCard } from "./testCard";
import { marketLinks, quickShopLinks } from "./links";

it("sends Japanese picks and Explore cards to the correct search language and labels a set link", () => {
  const links = quickShopLinks({ name: "Eevee", set: "Example", number: "114", jp: true, pid: null });
  expect(links.find((x) => x.label === "TCGplayer")?.href).toContain("/pokemon-japan/");
  expect(decodeURIComponent(links.find((x) => x.label === "eBay")?.href ?? "")).toContain(
    "Japanese Eevee Example 114",
  );
  const setLink = links.find((x) => x.label === "DoubleHolo");
  expect(setLink?.title).toBe("Browse set");
  expect(setLink?.href).toContain("Japanese%20Example");
});
it("keeps collector suffix and CN finish in gift and saved card searches", () => {
  const c = testCard({
    lang: "CN",
    name: "Umbreon",
    set: "Gem Pack Vol. 2",
    number: "06 10/15",
    variant: "★ · Master Ball",
  });
  const link = buyUrl(c);
  expect(marketLinks(c)[0]?.href).toBe(link);
  expect(new URL(link).searchParams.get("_nkw")).toBe(
    "Simplified Chinese Umbreon Master Ball Gem Pack Vol. 2 06 10/15",
  );
});
it("uses the exact product even with no quote and separates history from shop links", () => {
  const links = marketLinks(testCard({ tcgProduct: 123, tcg: null }));
  expect(links.find((x) => x.label === "TCGplayer")?.href).toBe("https://www.tcgplayer.com/product/123");
  expect(links.filter((x) => x.history).map((x) => x.label)).toEqual(["PriceCharting", "eBay sold"]);
});
