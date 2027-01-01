import type { Catalog, CatalogCard } from "~/features/catalog/catalog";
import { cleanCatalogName, rarityOf } from "~/features/catalog/catalog";
import { gemKey } from "~/features/explore/gems/prices";
import type { PickCard } from "~/features/explore/picks";
import type { LiveCard } from "~/features/explore/tcgdex";
import { patternBaseArt } from "~/lib/images";
import { isGot, pidOf } from "./pricing";
import type { Card } from "./types";
import verified from "./verifiedArt.json";

type Fields = Pick<Card, "lang" | "name" | "set" | "number" | "variant">;
export type Candidate = Fields | Card | LiveCard | PickCard;
type Id = number | string;

// Read-only. Each row was checked side by side against TCGplayer product
// images and the exact Gem Pack checklist scans (the exact keys include
// the finish). Includes the TG11 / VMAX Climax 210 pair from #86. Don't
// import similarity groups or infer new links by species, artist or price.
const art = new Map<Id, Id>();
const base = (id: Id) => (typeof id === "number" ? (patternBaseArt()[id] ?? id) : id);
for (const row of verified) {
  const first = row[0];
  if (first !== undefined) for (const id of row) art.set(base(id), base(first));
}
const family = (id: Id) => art.get(base(id)) ?? base(id);

const fieldsKey = (c: Omit<Fields, "variant">) =>
  c.name.trim() && c.set.trim() && c.number.trim()
    ? JSON.stringify([c.lang, c.name.trim(), c.set.trim(), c.number.trim().replace(/^#/, "")]).toLowerCase()
    : "";

// Resolve only exact, complete fields. Count *all* products at this number
// before checking verified membership: an unlinked foil can make it ambiguous.
// Bucket by set once, lazily, only for lists with a link missing or manual Add.
const bySet = new WeakMap<Catalog, Map<string, CatalogCard[]>>();
const setKey = (jp: boolean, name: string) => (jp ? "JP:" : "EN:") + name.trim().toLowerCase();
const numberKey = (n: string) => n.trim().replace(/^#/, "").toLowerCase();
function setIndex(cat: Catalog) {
  const cached = bySet.get(cat);
  if (cached) return cached;
  const index = new Map<string, CatalogCard[]>();
  const buckets = cat.sets.map((set) => {
    const key = setKey(set.jp, set.name);
    const rows = index.get(key) ?? [];
    index.set(key, rows);
    return rows;
  });
  for (const row of cat.cards) buckets[row.set]?.push(row);
  bySet.set(cat, index);
  return index;
}

let patternSources: Set<number | undefined> | undefined;
function verifiedProduct(id: number) {
  const pattern = patternBaseArt();
  return art.has(base(id)) || !!pattern[id] || (patternSources ??= new Set(Object.values(pattern))).has(id);
}

export function exactCatalogRow(cat: Catalog, c: Fields) {
  const index = setIndex(cat);
  const number = numberKey(c.number);
  const rows = index.get(setKey(c.lang === "JP", c.set));
  if (!number || !rows) return null;
  let hit: CatalogCard | undefined;
  for (const row of rows) {
    if (numberKey(row.number) !== number) continue;
    if (hit) return null;
    hit = row;
  }
  if (!hit) return null;
  const name = c.name.trim().toLowerCase();
  if (name !== hit.name.trim().toLowerCase() && name !== cleanCatalogName(hit.name).trim().toLowerCase())
    return null;
  const variant = c.variant.trim().toLowerCase();
  if (variant && variant !== rarityOf(cat, hit).trim().toLowerCase()) return null;
  return hit;
}

function manualId(cat: Catalog, c: Fields) {
  const hit = exactCatalogRow(cat, c);
  return hit && verifiedProduct(hit.pid) ? hit.pid : null;
}

// An unsuccessful automatic price check can optimistically attach a product
// even when the requested finish didn't exist. Never treat that alone as proof.
// Direct listing links and stored product quotes still take precedence.
function unconfirmedVariant(c: Card) {
  return !!(c.noPrice && c.variant.trim() && !c.listing && !c.tcg?.productId);
}

export function needsArtCatalog(c: Card) {
  return c.lang !== "CN" && (!pidOf(c) || unconfirmedVariant(c)) && !!fieldsKey(c);
}

function identity(c: Candidate, catalog?: Catalog) {
  if ("gemCard" in c && c.gemCard) return identityForGem(c.gemCard);
  if ("pid" in c && c.gem) return identityForGem(c);
  if ("lang" in c && c.lang === "CN") return "variant" in c ? identityForGem(c) : null;
  const lang = "lang" in c ? c.lang : c.jp ? "JP" : "EN";
  const key = fieldsKey({ name: c.name, set: c.set, number: c.number, lang });
  const product = "pid" in c ? c.pid : "listing" in c ? pidOf(c) : "tcgProduct" in c ? c.tcgProduct : null;
  let id = product;
  if ("variant" in c && (!product || ("listing" in c && unconfirmedVariant(c)))) {
    id = key && catalog ? manualId(catalog, c) : null;
    if (product && product !== id) return null;
  }
  if (!id && !key) return null;
  return { id, lang, key, variant: ("variant" in c ? c.variant : c.rarity).trim().toLowerCase() };
}
function identityForGem(c: LiveCard | Fields) {
  const id = gemKey(c);
  return id ? { id, lang: "CN", key: id, variant: "" } : null;
}
type Identity = NonNullable<ReturnType<typeof identity>>;
interface Entry {
  card: Card;
  print: Identity;
}
// A lookup before the catalog arrives must not poison the resolved snapshot.
const saved = new WeakMap<readonly Card[], { catalog?: Catalog; index: Map<Id, Entry[]> }>();
function indexFor(cards: readonly Card[], catalog?: Catalog) {
  const cached = saved.get(cards);
  if (cached && cached.catalog === catalog) return cached.index;
  const index = new Map<Id, Entry[]>();
  for (const card of cards) {
    const print = identity(card, catalog);
    if (!print) continue;
    const keys = new Set<Id>();
    const entry = { card, print };
    if (print.id) keys.add(family(print.id));
    if (print.key) keys.add(print.key);
    for (const k of keys) {
      const group = index.get(k) ?? [];
      group.push(entry);
      index.set(k, group);
    }
  }
  saved.set(cards, { catalog, index });
  return index;
}

// The feed checks only indexed, verified families. Never use its fuzzy
// discovery groups to decide whether a saved card has the same illustration.
export function savedArtwork(cards: readonly Card[], printing: number | LiveCard | null, catalog?: Catalog) {
  if (!printing || !cards.length) return false;
  const id = typeof printing === "number" ? printing : gemKey(printing);
  return !!id && indexFor(cards, catalog).has(family(id));
}

export function printingMatches(
  cards: readonly Card[],
  candidate: Candidate,
  collection: string,
  catalog?: Catalog,
) {
  const target = identity(candidate, catalog);
  if (!target || !cards.length) return [];
  const index = indexFor(cards, catalog);
  const group = target.id ? index.get(family(target.id)) : undefined;
  const fields = target.key ? index.get(target.key) : undefined;
  if (!group && !fields) return [];
  const entries = new Set([...(group ?? []), ...(fields ?? [])]);
  return Array.from(entries)
    .flatMap(({ card, print }) => {
      if ("collections" in candidate && card.id === candidate.id) return [];
      let alternate = false;
      if (print.id && target.id && print.id !== target.id) {
        if (family(print.id) !== family(target.id)) return [];
        alternate = true;
      }
      if (!alternate && (target.lang !== print.lang || (print.variant && print.variant !== target.variant)))
        return [];
      const here = !!collection && card.collections.includes(collection);
      const place = here ? collection : card.collections.join(", ");
      const status = isGot(card) ? "Got" : "Want";
      const label = alternate ? "Same art" : "This printing";
      const where = here ? "in " + place : collection ? "elsewhere" : place ? "in " + place : "on My list";
      const title = [label + " " + where, status, !here && collection ? place || "My list" : ""]
        .filter(Boolean)
        .join(" · ");
      // Catalog finishes may be part of the printed product name instead
      // of a separate variant. Do not substitute a default price subtype.
      const qualifier = card.name !== candidate.name ? /\(([^()]+)\)$/u.exec(card.name)?.[1] : "";
      const detail = [
        card.lang,
        card.set + (card.number ? " #" + card.number : ""),
        qualifier !== card.variant ? qualifier : "",
        card.variant,
      ]
        .filter(Boolean)
        .join(" · ");
      return [{ card, alternate, here, status, title, detail, text: title + " · " + detail }];
    })
    .sort(
      (a, b) =>
        Number(b.here) - Number(a.here) ||
        Number(a.alternate) - Number(b.alternate) ||
        Number(isGot(b.card)) - Number(isGot(a.card)),
    );
}
export type PrintMatch = ReturnType<typeof printingMatches>[number];
