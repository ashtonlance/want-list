import { isGot, pidOf } from "~/features/cards/pricing";
import type { Card } from "~/features/cards/types";
import {
  browseSetKey,
  cleanCatalogName,
  rarityOf,
  realPrice,
  setOf,
  type Catalog,
  type CatalogCard,
} from "~/features/catalog/catalog";
import type { BrowseSet } from "~/features/explore/browseSets";
import { repage } from "~/features/binders/slots";
import type { Slot } from "~/features/binders/types";
import { numberSortKey } from "~/lib/format";

export const GROUPS = ["main", "secret", "variants"] as const;
export type ChecklistGroup = (typeof GROUPS)[number];
export interface ChecklistRow {
  printing: CatalogCard;
  rarity: string;
  tracked?: Card;
}

const SPECIAL_PRINT =
  /\b(reverse holo(?:foil)?|cosmos holo(?:foil)?|master ball|pok[eé] ball|friend ball|quick ball|dusk ball|love ball|foil pattern|team rocket pattern|energy symbol pattern|cracked ice|stamped|stamp|first edition|1st edition|shadowless|unlimited|pre.?release|staff|deck exclusive)\b/i;
/** Actual card names like "Master Ball" must not be mistaken for foil labels. */
const isSpecialName = (name: string) =>
  [...name.matchAll(/\(([^)]+)\)/g)].some(([, suffix]) => SPECIAL_PRINT.test(suffix ?? "")) ||
  SPECIAL_PRINT.test(name.split(" - ").slice(1).join(" "));
const hasNonstandardFinish = (card: Card) =>
  [card.variant, card.tcg?.sub ?? ""].some(
    (value) => !/^unlimited(?: holofoil)?$/i.test(value.trim()) && SPECIAL_PRINT.test(value),
  );
const GALLERY = /^(?:TG|GG|SV)\d/i;
const EXPLICIT_EXTRA = /secret|hyper rare|rainbow rare|shiny ultra rare/i;
const MODERN_EXTRA =
  /illustration|art rare|^ultra rare$|^super rare$|^shiny rare$|^mega (?:attack|ultra) rare$/i;
const NORMAL_RARITY = /^(common|uncommon|rare|holo rare|double rare)$/i;
const NUMBER = /^(\d+)(?:\/\d+)?$/;
const printed = /(?:^| - )(\d+)\/(\d+)(?=$|[\s(])/;

function numberOf(c: CatalogCard): number {
  return Number(NUMBER.exec(c.number.trim())?.[1] ?? 0);
}

/** Use the printed denominator when available. The provider drops it on most rows.
 * For modern sets with a complete numeric run and a clear parallel rarities tail, infer only that tail.
 * Otherwise classify only explicit bonus cards, never from a high number alone.
 */
function mainBoundary(rows: readonly CatalogCard[], cat: Catalog, date: string): number {
  const printedTotals = new Set(
    rows.flatMap((c) => {
      const match = printed.exec(c.number) ?? printed.exec(c.name);
      return match ? [Number(match[2])] : [];
    }),
  );
  const ordinary = rows.filter((c) => NORMAL_RARITY.test(rarityOf(cat, c)));
  const lastOrdinary = ordinary.reduce((max, c) => Math.max(max, numberOf(c)), 0);
  const printedTotal = printedTotals.size === 1 ? [...printedTotals][0] : undefined;
  if (printedTotal && printedTotal >= lastOrdinary) return printedTotal;

  if (
    !date ||
    date < "2023-01-01" ||
    !lastOrdinary ||
    !ordinary.some((c) => /double rare/i.test(rarityOf(cat, c)))
  )
    return 0;
  const byNumber = new Set(rows.map(numberOf));
  if (lastOrdinary > byNumber.size) return 0;
  for (let i = 1; i <= lastOrdinary; i++) if (!byNumber.has(i)) return 0;
  const tail = rows.filter((c) => numberOf(c) > lastOrdinary);
  return tail.length &&
    tail.every((c) => EXPLICIT_EXTRA.test(rarityOf(cat, c)) || MODERN_EXTRA.test(rarityOf(cat, c)))
    ? lastOrdinary
    : 0;
}

function printingKey(printing: CatalogCard): string {
  return `${numberOf(printing) || printing.number.toUpperCase()}|${cleanCatalogName(printing.name)
    .normalize("NFKC")
    .trim()
    .toLocaleLowerCase()}`;
}

export function buildChecklist(
  cat: Catalog,
  set: Pick<BrowseSet, "key" | "jp" | "released" | "date">,
  cards: readonly Card[],
): Record<ChecklistGroup, ChecklistRow[]> {
  const out: Record<ChecklistGroup, ChecklistRow[]> = { main: [], secret: [], variants: [] };
  if (!set.released) return out;
  const product = new Map<number, Card[]>();
  for (const c of cards) {
    if (c.lang !== (set.jp ? "JP" : "EN")) continue;
    const pid = pidOf(c);
    if (pid !== null) {
      const existing = product.get(pid);
      if (existing) existing.push(c);
      else product.set(pid, [c]);
    }
  }
  const setIndices = new Set<number>();
  cat.sets.forEach((s, index) => {
    if (browseSetKey(s.name, s.jp) === set.key) setIndices.add(index);
  });
  const rows = [
    ...new Map(
      cat.cards.filter((c) => setIndices.has(c.set) && Boolean(c.name)).map((c) => [c.pid, c]),
    ).values(),
  ].sort(
    (a, b) =>
      numberSortKey(a.number) - numberSortKey(b.number) ||
      a.name.localeCompare(b.name) ||
      Number(!NORMAL_RARITY.test(rarityOf(cat, a))) - Number(!NORMAL_RARITY.test(rarityOf(cat, b))) ||
      a.pid - b.pid,
  );
  const base = rows.filter((r) => !isSpecialName(r.name));
  const boundary = mainBoundary(base, cat, set.date);
  const prev = new Set<string>();
  for (const printing of rows) {
    const rarity = rarityOf(cat, printing);
    const key = printingKey(printing);
    const first = !prev.has(key);
    const special = isSpecialName(printing.name);
    if (!special) prev.add(key);
    const variant = special || !first;
    const ownedMatch = product.get(printing.pid)?.filter((c) => variant || !hasNonstandardFinish(c));
    // If the list contains both a wanted record and an owned copy, use the owned one.
    const tracked = ownedMatch?.find(isGot) ?? ownedMatch?.[0];
    const group = variant
      ? "variants"
      : (boundary && numberOf(printing) > boundary) ||
          GALLERY.test(printing.number) ||
          EXPLICIT_EXTRA.test(rarity)
        ? "secret"
        : "main";
    out[group].push({ printing, rarity, tracked });
  }
  return out;
}

export const isCollected = ({ tracked }: ChecklistRow) => tracked !== undefined && isGot(tracked);

/** Existing list cards remain linked. Missing cards become exact catalog slots, not new want-list records. */
export function checklistSlots(
  cat: Catalog,
  rows: readonly ChecklistRow[],
  pockets: number,
): (Slot | null)[] {
  const slots = rows.map(({ printing, tracked, rarity }): Slot => {
    if (tracked) return { k: "c", id: tracked.id };
    const set = setOf(cat, printing);
    return {
      k: "w",
      pid: printing.pid,
      n: printing.name,
      s: set.name,
      no: printing.number,
      r: rarity,
      m: realPrice(printing.market) || null,
      jp: set.jp,
    };
  });
  return repage(slots, pockets);
}
