// Cardmarket publishes this Pokémon guide daily in EUR. Run after Vite copies
// public/ so each Pages build refreshes the guide without touching list data,
// adding a scheduled job or changing the EN/JP price history.
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const GUIDE = "https://downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_6.json";
const positive = x => Number.isFinite(x) && x > 0 ? x : null;

// The checked-in snapshot also pins product IDs and price columns. See
// tools/gem-prices.md. Never reassign by current row order, name or price.
export function refresh(snapshot, guide) {
  const asOf = new Date(guide.createdAt).toISOString();
  if (guide.version !== 1 || asOf < snapshot.asOf || Date.parse(asOf) > Date.now() + 3600000)
    throw Error("Unexpected Cardmarket guide version or timestamp");
  const products = new Map();
  for (const p of guide.priceGuides) {
    if (p.idCategory !== 51) continue;
    if (products.has(p.idProduct)) throw Error("Duplicate Pokémon product");
    products.set(p.idProduct, p);
  }
  const items = {};
  let priced = 0;
  for (const [key, [id, column]] of Object.entries(snapshot.items)) {
    const p = products.get(id);
    if (column !== "holo" && column !== "standard") throw Error("Unknown price column");
    const suffix = column === "holo" ? "-holo" : "";
    const avg = positive(p?.["avg30" + suffix]);
    const low = positive(p?.["low" + suffix]);
    if (avg || low) priced++;
    items[key] = [id, column, avg, low];
  }
  if (priced < Object.keys(items).length * 0.9) throw Error("Incomplete Cardmarket guide");
  return { ...snapshot, asOf, items };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href &&
    (process.env.GITHUB_ACTIONS === "true" || process.argv.includes("--refresh"))) {
  const snapshot = JSON.parse(await readFile(new URL("../public/gem-prices.json", import.meta.url), "utf8"));
  try {
    const res = await fetch(GUIDE, { signal: AbortSignal.timeout(25000) });
    if (!res.ok) throw Error("HTTP " + res.status);
    const next = refresh(snapshot, await res.json());
    await writeFile(new URL("../dist/gem-prices.json", import.meta.url), JSON.stringify(next) + "\n");
    console.log("Cardmarket Gem Packs", next.asOf, Object.keys(next.items).length);
  } catch (error) {
    console.warn("Keeping dated Gem Pack snapshot", snapshot.asOf, error.message);
  }
}
