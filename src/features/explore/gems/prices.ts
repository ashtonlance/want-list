import { useQuery } from "@tanstack/react-query";
import type { Card } from "~/features/cards/types";
import { formatMoney } from "~/lib/format";
import { isRecord } from "~/lib/json";
import type { LiveCard } from "../tcgdex";

type Identity = LiveCard | Pick<Card, "lang" | "set" | "number" | "name" | "variant">;

// Match the full saved printing, including finish. Never use the TCGplayer
// product/price fields, which also drive USD totals and collection history.
function gemPrint(card: Identity) {
  const volume = /^Gem Pack Vol\. ([1-9]\d*)$/.exec(card.set)?.[1];
  if (!volume || !/^\d\d \d\d\/\d\d$/.test(card.number)) return null;
  const code = `CBB${volume}C`;
  let variant;
  if ("lang" in card) {
    if (card.lang !== "CN") return null;
    variant = card.variant;
  } else {
    if (!card.gem || card.setId !== code) return null;
    variant = `${card.rarity} · ${card.gem.finish}`;
  }
  return { code, key: `${code} ${card.number} ${card.name} ${variant}` };
}

export const gemKey = (card: Identity) => gemPrint(card)?.key;

export function gemIdentity(card: Identity) {
  const match = gemPrint(card);
  if (!match) return null;
  const { code, key } = match;
  const number = card.number.replace(" ", "");
  const query = encodeURIComponent(`${card.name} ${code} "${number}"`);
  return {
    key,
    sold: `https://www.ebay.com/sch/i.html?_nkw=${query}&LH_Sold=1&LH_Complete=1`,
    asking: `https://www.ebay.com/sch/i.html?_nkw=${query}&LH_BIN=1&_sop=15`,
  };
}

export interface GemQuote {
  product: number;
  average: number | null;
  low: number | null;
}
const positive = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);

function parseRate(fx: unknown) {
  if (
    !isRecord(fx) ||
    fx.source !== "ECB" ||
    typeof fx.date !== "string" ||
    !/^\d{4}-\d\d-\d\d$/.test(fx.date) ||
    !(Date.parse(fx.date) <= Date.now()) ||
    !new Date(fx.date).toISOString().startsWith(fx.date) ||
    typeof fx.usdPerEur !== "number" ||
    !Number.isFinite(fx.usdPerEur) ||
    fx.usdPerEur < 0.5 ||
    fx.usdPerEur > 2
  )
    return null;
  return { date: fx.date, usdPerEur: fx.usdPerEur, fallback: fx.fallback === true };
}

// Return only display text. Converted guide estimates never enter stored prices or totals.
export function gemPrice(amount: number, fx: ReturnType<typeof parseRate> | undefined) {
  if (!fx) return eur(amount);
  return "≈" + formatMoney(amount * fx.usdPerEur);
}

export function parseGuide(data: unknown) {
  if (
    !isRecord(data) ||
    data.source !== "Cardmarket" ||
    data.currency !== "EUR" ||
    typeof data.asOf !== "string" ||
    !Number.isFinite(Date.parse(data.asOf)) ||
    !isRecord(data.items)
  )
    throw Error("Invalid Gem Pack guide");
  const items: Record<string, GemQuote> = {};
  for (const [key, tuple] of Object.entries(data.items)) {
    if (
      !key.startsWith("CBB") ||
      !Array.isArray(tuple) ||
      tuple.length !== 4 ||
      (tuple[1] !== "holo" && tuple[1] !== "standard")
    )
      continue;
    const product = positive(tuple[0]);
    if (product && Number.isSafeInteger(product))
      items[key] = { product, average: positive(tuple[2]), low: positive(tuple[3]) };
  }
  if (!Object.keys(items).length) throw Error("Empty Gem Pack guide");
  return { asOf: new Date(data.asOf).toISOString(), fx: parseRate(data.fx), items };
}

export function useGemPrices(enabled = true) {
  return useQuery({
    queryKey: ["gem-prices"],
    enabled,
    staleTime: 30 * 60_000,
    retry: 1,
    queryFn: async ({ signal }) => {
      const response = await fetch(import.meta.env.BASE_URL + "gem-prices.json", {
        cache: "no-cache",
        signal,
      });
      if (!response.ok) throw Error("Gem Pack price guide unavailable");
      return parseGuide(await response.json());
    },
  });
}

const euro = new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR" });
export const eur = (amount: number) => euro.format(amount);
