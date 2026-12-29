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

// The daily file has one observation date and quotes units per euro.
const ECB = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";
const PUBLISHED = "https://ashtonlance.github.io/want-list/gem-prices.json";

function valid(rate) {
  return rate?.source === "ECB" && typeof rate.date === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(rate.date) && Date.parse(rate.date) <= Date.now() &&
    new Date(rate.date).toISOString().startsWith(rate.date) &&
    Number.isFinite(rate.usdPerEur) && rate.usdPerEur >= 0.5 && rate.usdPerEur <= 2;
}

export function exchangeRate(xml, published, snapshot) {
  const dates = [...xml.matchAll(/<Cube\s+time=['"](\d{4}-\d\d-\d\d)['"]\s*>/g)];
  const dollars = [...xml.matchAll(/<Cube\s+currency=['"]USD['"]\s+rate=['"](\d+(?:\.\d+)?)['"]\s*\/>/g)];
  const daily = xml.includes("European Central Bank") && xml.trimEnd().endsWith("</gesmes:Envelope>") &&
    dates.length === 1 && dollars.length === 1 && dollars[0].index > dates[0].index
    ? { source: "ECB", date: dates[0][1], usdPerEur: Number(dollars[0][1]) } : null;
  // Only reuse a validated rate. Never import products or prices from the previous deploy.
  const best = [daily, published, snapshot].filter(valid).sort((a, b) => b.date.localeCompare(a.date))[0];
  return best ? { source: "ECB", date: best.date, usdPerEur: best.usdPerEur, fallback: best !== daily } : null;
}

async function download(url, timeout) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw Error("HTTP " + res.status);
  return res;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href &&
    (process.env.GITHUB_ACTIONS === "true" || process.argv.includes("--refresh"))) {
  const snapshot = JSON.parse(await readFile(new URL("../public/gem-prices.json", import.meta.url), "utf8"));
  const [prices, xml, published] = await Promise.all([
    download(GUIDE, 25000).then(r => r.json()).then(guide => refresh(snapshot, guide)).catch(error => {
      console.warn("Keeping dated Gem Pack snapshot", snapshot.asOf, error.message);
      return snapshot;
    }),
    download(ECB, 10000).then(r => r.text()).catch(() => ""),
    download(PUBLISHED, 10000).then(r => r.json()).then(guide => guide.fx).catch(() => null),
  ]);
  const fx = exchangeRate(xml, published, snapshot.fx);
  await writeFile(new URL("../dist/gem-prices.json", import.meta.url), JSON.stringify({ ...prices, fx }) + "\n");
  console.log("Cardmarket Gem Packs", prices.asOf, Object.keys(prices.items).length, fx ?? "EUR only");
}
