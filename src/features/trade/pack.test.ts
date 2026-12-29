import { it, expect } from "vitest";
import { testCard } from "../cards/testCard";
import { gems } from "../explore/gems/catalog";
import { toTradeCard } from "./shortlist";
import { approvedImage, faceKey } from "./pack";
it("only prepares images of exact pinned printings, including both Gem hosts", () => {
  const en = toTradeCard(testCard({ tcgProduct: 42 }));
  expect(approvedImage(en)).toBe(en.image);
  expect(approvedImage({ ...en, product: 43 })).toBeNull();
  expect(faceKey({ ...en, identityVariant: "Holofoil" })).not.toBe(faceKey(en));
  for (const set of ["CBB2C", "CBB8C"]) {
    const g = gems.find((x) => x.setId === set);
    if (!g) throw Error();
    const pin = toTradeCard(
      testCard({
        lang: "CN",
        name: g.name,
        number: g.number,
        set: g.set,
        img: g.img,
        variant: g.rarity + " · " + g.gem.finish,
      }),
    );
    expect(approvedImage(pin)).toBe(g.img);
    expect(approvedImage({ ...pin, variant: "Unknown" })).toBeNull();
    expect(approvedImage({ ...pin, image: g.img + "?random" })).toBeNull();
    expect(approvedImage({ ...pin, image: "https://cdn.shopify.com/other.png" })).toBeNull();
  }
});
