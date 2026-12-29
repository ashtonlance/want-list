import { pidOf } from "./pricing";
import { slugify } from "~/lib/format";
import type { Card } from "./types";

export interface ShopLink {
  label: string;
  href: string;
  title?: string;
  history?: boolean;
}

export const tcgProductUrl = (pid: number | string): string => `https://www.tcgplayer.com/product/${pid}`;

export const tcgSearchUrl = (q: string, jp = false): string =>
  `https://www.tcgplayer.com/search/${jp ? "pokemon-japan" : "pokemon"}/product?q=${encodeURIComponent(q)}`;

export const ebayBuyNowUrl = (q: string): string =>
  `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(q)}&LH_BIN=1&_sop=15`;

export const dhSetUrl = (set: string, jp = false): string =>
  `https://doubleholo.com/marketplace?sets=${encodeURIComponent("Pokemon " + (jp ? "Japanese " : "") + set)}`;

type LinkCard = Pick<
  Card,
  "name" | "number" | "variant" | "set" | "lang" | "dhUrl" | "tcg" | "tcgProduct" | "listing"
>;

export function queryText(c: LinkCard): string {
  return [
    c.lang === "CN" ? "Simplified Chinese" : c.lang === "JP" ? "Japanese" : "",
    c.name,
    c.lang === "CN" ? c.variant.split(" · ").at(-1) : /reverse|1st|foil/i.test(c.variant) ? c.variant : "",
    c.set,
    c.number,
  ]
    .filter(Boolean)
    .join(" ");
}

function dhLink(c: LinkCard): ShopLink {
  if (c.dhUrl) return { label: "DoubleHolo", href: c.dhUrl, title: "Card page" };
  if (c.set)
    return {
      label: "DoubleHolo",
      href: dhSetUrl(c.set, c.lang === "JP"),
      title: "Browse set",
    };
  return {
    label: "DoubleHolo",
    href: `https://doubleholo.com/pokemon/${slugify(c.name.split(" ")[0])}`,
    title: "Browse Pokémon",
  };
}

/** Where to shop for a card on the list, most useful first. */
export function marketLinks(c: LinkCard): ShopLink[] {
  if (c.lang === "CN") return [{ label: "eBay", href: ebayBuyNowUrl(queryText(c)) }];
  const q = encodeURIComponent(queryText(c));
  const pid = pidOf(c);
  const short = queryText(c);
  return [
    dhLink(c),
    {
      label: "TCGplayer",
      href: pid ? tcgProductUrl(pid) : tcgSearchUrl(short, c.lang === "JP"),
    },
    {
      label: "eBay",
      href: `https://www.ebay.com/sch/i.html?_nkw=${q}+pokemon&LH_BIN=1&_sop=15`,
      title: "Buy It Now, sorted by price plus shipping",
    },
    {
      label: "Cardmarket",
      href: `https://www.cardmarket.com/en/Pokemon/Products/Search?searchString=${encodeURIComponent(short)}`,
    },
    { label: "Mercari", href: `https://www.mercari.com/search/?keyword=${q}+pokemon` },
    {
      label: "PriceCharting",
      history: true,
      href: `https://www.pricecharting.com/search-products?type=prices&q=${q}`,
    },
    {
      label: "eBay sold",
      history: true,
      href: `https://www.ebay.com/sch/i.html?_nkw=${q}+pokemon&LH_Sold=1&LH_Complete=1`,
      title: "What it actually sold for",
    },
  ];
}

/** Shop links for a card that isn't on the list yet (a pick or a live card). */
export function quickShopLinks(c: {
  name: string;
  set: string;
  number: string;
  pid: number | null;
  jp: boolean;
}): ShopLink[] {
  return [
    {
      label: "TCGplayer",
      href: c.pid ? tcgProductUrl(c.pid) : tcgSearchUrl(`${c.name} ${c.number} ${c.set}`, c.jp),
    },
    {
      label: "eBay",
      href: ebayBuyNowUrl(`${c.jp ? "Japanese " : ""}${c.name} ${c.set} ${c.number} pokemon`),
    },
    { label: "DoubleHolo", href: dhSetUrl(c.set, c.jp), title: "Browse set" },
  ];
}
