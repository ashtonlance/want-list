import { expect, it } from "vitest";
import { hasMatchingPreviewImage } from "./model";
import { publishedPreviews } from "./previews";

it("uses a distinct matched Japanese scan for every English Flowing Fists preview", () => {
  const expected = {
    "082/080": [735469, "080/078"],
    "083/080": [735351, "081/078"],
    "087/080": [735352, "086/078"],
    "092/080": [735482, "096/078"],
    "111/080": [735353, "110/078"],
    "112/080": [735496, "111/078"],
    "091/080": [735476, "090/078"],
  };
  expect(publishedPreviews).toHaveLength(7);
  expect(new Set(publishedPreviews.map((row) => row.image)).size).toBe(7);
  for (const row of publishedPreviews) {
    const [pid, number] = expected[row.number as keyof typeof expected];
    expect(row.image).toBe(`https://tcgplayer-cdn.tcgplayer.com/product/${pid}_400w.jpg`);
    expect(row.lang).toBe("EN");
    expect(row.artworkPrint).toEqual({ lang: "JP", set: "Aura Seeker", number });
  }
});

it("does not show a Japanese reference as an English preview printing", () => {
  expect(publishedPreviews.filter((row) => hasMatchingPreviewImage(row))).toEqual([]);
  const [preview] = publishedPreviews;
  if (!preview) throw new Error("Expected a seed preview");
  const exact = {
    ...preview,
    artworkPrint: undefined,
    imageLang: "EN" as const,
    image: "https://example.test/verified.jpg",
  };
  expect(hasMatchingPreviewImage(exact)).toBe(true);
  expect(hasMatchingPreviewImage({ ...exact, imageLang: "JP" })).toBe(false);
  expect(hasMatchingPreviewImage({ ...exact, image: "" })).toBe(false);
});
