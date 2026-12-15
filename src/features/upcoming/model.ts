import type { Doc } from "~/data/docs";
import { browseSetKey, type Catalog } from "~/features/catalog/catalog";
import { numberSortKey } from "~/lib/format";
import type { LiveUi } from "~/features/explore/state";

export const UPCOMING_PREFIX = "meta:upcoming:";
export const LOCAL_KEY = "poke-cards.upcoming.v1";

export interface UpcomingCard {
  name: string;
  set: string;
  number: string;
  source: string;
  image: string;
  /** Editor confirms the image is the same printing and language. */
  imageLang?: "EN" | "JP";
  lang: "EN" | "JP";
}
export interface UpcomingRow extends UpcomingCard {
  id: string;
  published: string;
  artworkPrint?: { set: string; lang: "JP"; number: string };
}

function publicLink(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "";
  if (value.length > 2048) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password ? value : null;
  } catch {
    return null;
  }
}

export function normalizeUpcoming(data: Record<string, unknown>): UpcomingCard | null {
  const field = (key: string) => (typeof data[key] === "string" ? data[key] : "");
  const name = field("name").trim().slice(0, 100);
  const set = field("set").trim().slice(0, 100);
  const number = field("number").trim().replace(/^#\s*/, "").slice(0, 40);
  const source = publicLink(field("source"));
  const image = publicLink(field("image"));
  if (!name || !set || source === null || image === null) return null;
  const imageLang = data.imageLang === "JP" || data.imageLang === "EN" ? data.imageLang : undefined;
  return {
    name,
    set,
    number,
    source,
    image,
    lang: data.lang === "JP" ? "JP" : "EN",
    ...(imageLang ? { imageLang } : {}),
  };
}

const fold = (s: string) => s.normalize("NFKC").toLowerCase();
const num = (s: string) =>
  fold(s.split("/")[0] ?? "")
    .trim()
    .replace(/^0+(?=\d)/, "");
export const upcomingId = (card: UpcomingCard) =>
  UPCOMING_PREFIX +
  encodeURIComponent(JSON.stringify([card.lang, fold(card.set), fold(card.name), num(card.number)]));

/** A different-language reference can help verify a leak, but cannot represent that printing in Explore. */
export function hasMatchingPreviewImage(row: UpcomingRow, cat?: Catalog) {
  if (!row.image || row.imageLang !== row.lang || row.artworkPrint) return false;
  const pid = /^https:\/\/tcgplayer-cdn\.tcgplayer\.com\/product\/(\d+)(?:_[^/?]+)?\.jpg(?:\?|$)/.exec(
    row.image,
  )?.[1];
  const imageCard = pid ? cat?.byPid.get(Number(pid)) : undefined;
  if (!imageCard) return true;
  const set = cat?.sets[imageCard.set];
  return (
    !!set &&
    browseSetKey(set.name, set.jp) === browseSetKey(row.set, row.lang === "JP") &&
    fold(imageCard.name) === fold(row.name) &&
    num(imageCard.number) === num(row.number)
  );
}

export function parseUpcoming(docs: readonly Doc[]): UpcomingRow[] {
  return docs.flatMap((d) => {
    if (!d.id.startsWith(UPCOMING_PREFIX) || d.data.kind !== "upcoming-card") return [];
    const card = normalizeUpcoming(d.data);
    return card
      ? [{ ...card, id: d.id, published: typeof d.data.published === "string" ? d.data.published : "" }]
      : [];
  });
}

export function readLocalDrafts(): UpcomingCard[] {
  try {
    const drafts: unknown = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "[]");
    return Array.isArray(drafts)
      ? drafts.flatMap((v: unknown) =>
          v && typeof v === "object" && !Array.isArray(v)
            ? (normalizeUpcoming(v as Record<string, unknown>) ?? [])
            : [],
        )
      : [];
  } catch {
    return [];
  }
}

const alpha = new Intl.Collator("en", { sensitivity: "base", numeric: true });
export function feedUpcoming(
  cards: readonly UpcomingRow[],
  cat: Catalog | undefined,
  ui: LiveUi,
  q: string,
  set = "",
) {
  if (
    ui.look !== "any" ||
    ui.rarity ||
    (ui.feedPrice !== "any" && ui.feedPrice !== "unpriced") ||
    (ui.era !== "any" && ui.era !== "soon")
  )
    return [];
  const words = fold(q).split(/\s+/).filter(Boolean);
  const eligible = cards.filter((c) => {
    if (set && browseSetKey(c.set, c.lang === "JP") !== set) return false;
    if (ui.lang !== "both" && (ui.lang === "jp") !== (c.lang === "JP")) return false;
    const hay = fold(
      [c.name, c.set, c.number, c.number ? "#" + c.number : "", "unofficial upcoming"].join(" "),
    );
    return words.every((w) => hay.includes(w));
  });
  if (!eligible.length) return [];
  // Once the same numbered printing is in the official catalog, show that one instead.
  const foundSets = new Map<number, Set<string>>();
  const setIndices = new Map(cat?.sets.map((s, i) => [JSON.stringify([s.jp, fold(s.name)]), i]));
  for (const c of eligible) {
    const i = setIndices.get(JSON.stringify([c.lang === "JP", fold(c.set)]));
    if (i !== undefined && c.number && !foundSets.has(i)) foundSets.set(i, new Set());
  }
  if (foundSets.size && cat)
    for (const r of cat.cards) foundSets.get(r.set)?.add(JSON.stringify([fold(r.name), num(r.number)]));
  return eligible
    .filter((c) => {
      const i = setIndices.get(JSON.stringify([c.lang === "JP", fold(c.set)]));
      return (
        i === undefined || !c.number || !foundSets.get(i)?.has(JSON.stringify([fold(c.name), num(c.number)]))
      );
    })
    .sort((a, b) => b.published.localeCompare(a.published) || alpha.compare(a.name, b.name));
}

export type ExploreRow = number | UpcomingRow;

const sortName = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, "");
export function combineFeed(
  cat: Catalog,
  official: readonly number[],
  upcoming: readonly UpcomingRow[],
  sort: LiveUi["feedSort"],
): readonly ExploreRow[] {
  if (!upcoming.length) return official;
  if (sort === "new") return [...upcoming, ...official];
  if (sort === "number" || sort === "number-asc") {
    const number = (row: ExploreRow) =>
      numberSortKey(typeof row === "number" ? (cat.cards[row]?.number ?? "") : row.number);
    const direction = sort === "number" ? -1 : 1;
    return [...official, ...upcoming].sort((a, b) => direction * (number(a) - number(b)));
  }
  if (sort !== "name") return [...official, ...upcoming];
  // Official rows are already sorted. Merge the short unofficial list rather than resorting the catalog.
  const pending = [...upcoming].sort((a, b) => alpha.compare(sortName(a.name), sortName(b.name)));
  const joined: ExploreRow[] = [];
  let next = 0;
  for (const i of official) {
    let preview = pending[next];
    while (preview && alpha.compare(sortName(preview.name), sortName(cat.cards[i]?.name ?? "")) < 0) {
      joined.push(preview);
      preview = pending[++next];
    }
    joined.push(i);
  }
  return [...joined, ...pending.slice(next)];
}
