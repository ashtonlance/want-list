import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { imageCandidates, tcgImage } from "../src/lib/images.ts";

// Describe the exact-product candidates shipped with this catalog. Never include
// base illustrations, bundles, preview references, user uploads or prices.
const bytes = await readFile("dist/catalog.json");
const { cards } = JSON.parse(bytes);
const ids = new Set(cards.map((card) => card[0]));
const alternates = {};
for (const id of ids) {
  const other = imageCandidates(tcgImage(id)).filter((url) => url.startsWith("https://assets.tcgdex.net/"));
  if (other.length) alternates[id] = other;
}
const manifest = {
  schema: 1,
  catalogSha256: createHash("sha256").update(bytes).digest("hex"),
  products: ids.size,
  alternates,
};
await writeFile("dist/printing-images.json", JSON.stringify(manifest) + "\n");
