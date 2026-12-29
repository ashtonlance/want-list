import type { Catalog } from "~/features/catalog/catalog";
import { cleanCatalogName } from "~/features/catalog/catalog";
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

// Only manual input needs a reverse lookup. Resolve complete, unambiguous
// fields against linked products in Add's existing catalog, once per snapshot.
const manuals = new WeakMap<Catalog, Map<string, number | null>>();
function manualId(cat: Catalog, key: string) {
  let index = manuals.get(cat);
  if (!index) {
    index = new Map();
    const patterns = patternBaseArt();
    const ids = new Set([...Object.keys(patterns).map(Number), ...Object.values(patterns), ...art.keys()]);
    for (const pid of ids) {
      if (typeof pid !== "number") continue;
      const row = cat.byPid.get(pid);
      const set = row && cat.sets[row.set];
      if (!row || !set) continue;
      const k = fieldsKey({
        lang: set.jp ? "JP" : "EN",
        name: cleanCatalogName(row.name),
        set: set.name,
        number: row.number,
      });
      index.set(k, index.has(k) ? null : pid);
    }
    manuals.set(cat, index);
  }
  return index.get(key);
}

function identity(c: Candidate, catalog?: Catalog) {
  if ("gemCard" in c && c.gemCard) return identityForGem(c.gemCard);
  if ("pid" in c && c.gem) return identityForGem(c);
  if ("lang" in c && c.lang === "CN") return "variant" in c ? identityForGem(c) : null;
  const lang = "lang" in c ? c.lang : c.jp ? "JP" : "EN";
  const key = fieldsKey({ name: c.name, set: c.set, number: c.number, lang });
  const id =
    ("pid" in c ? c.pid : "listing" in c ? pidOf(c) : "tcgProduct" in c ? c.tcgProduct : null) ??
    (key && catalog ? manualId(catalog, key) : null);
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
const saved = new WeakMap<readonly Card[], Map<Id, Entry[]>>();
function indexFor(cards: readonly Card[]) {
  let index = saved.get(cards);
  if (index) return index;
  index = new Map();
  for (const card of cards) {
    const print = identity(card);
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
  saved.set(cards, index);
  return index;
}

// The feed checks only indexed, verified families. Never use its fuzzy
// discovery groups to decide whether a saved card has the same illustration.
export function savedArtwork(cards: readonly Card[], printing: number | LiveCard | null) {
  if (!printing || !cards.length) return false;
  const id = typeof printing === "number" ? printing : gemKey(printing);
  return !!id && indexFor(cards).has(family(id));
}

export function printingMatches(
  cards: readonly Card[],
  candidate: Candidate,
  collection: string,
  catalog?: Catalog,
) {
  const target = identity(candidate, catalog);
  if (!target || !cards.length) return [];
  const index = indexFor(cards);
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
