import { vectorFor, likeness, type Vector } from "./visual";
import type { ArtIndex } from "./art";
import { fullArtCards } from "~/features/catalog/rarity";
import { artistOf, setOf, realPrice, type Catalog } from "~/features/catalog/catalog";
import { pidOf } from "~/features/cards/pricing";
import type { Card } from "~/features/cards/types";
import { hasMatchingPreviewImage, type UpcomingRow } from "~/features/upcoming/model";
import { gems, type GemCard } from "../gems/catalog";
import { gemIdentity } from "../gems/prices";
import { isPickAdded, parsePick, WILDCARDS, type PickCard } from "../picks";
import { withLines, speciesKey } from "./taste";
import { sanitizedDates } from "~/features/catalog/feed";
import { speciesOf } from "./features";
import { illustration } from "./illustrations";
import { titleIntent } from "./title";
import { dayHash } from "./rank";
import type { RefillInput } from "../refill";

// Exact checklist ID and set/number/finish must still agree when a saved decision is read.
const byId = new Map(gems.map((g) => [g.id, g]));
const byIdentity = new Map(gems.map((g) => [gemIdentity(g)?.key, g]));
export const printKey = (p: PickCard) =>
  p.gemCard?.id ?? (p.tcgProduct ? "cat:" + String(p.tcgProduct) : (p.tcgdexId ?? p.id));
export const artKey = (p: PickCard) => illustration(printKey(p));
export function currentPick(id: string, data: Record<string, unknown>, cat?: Catalog) {
  if (data.lang === "CN") {
    const g = typeof data.gemId === "string" ? byId.get(data.gemId) : undefined;
    if (
      !g ||
      (data.finish !== undefined && g.gem.finish !== data.finish) ||
      data.number !== g.number ||
      data.set !== g.set ||
      data.name !== g.name
    )
      return null;
    return {
      ...parsePick(id, data, g),
      release: g.gem.date,
      preview: g.gem.preview,
      market: null,
      priceAsOf: "",
      tcgProduct: null,
      tcgdexId: null,
      img: g.img,
      rarity: g.rarity,
      illustrator: g.illustrator,
    };
  }
  const p = parsePick(id, data);
  const c = p.tcgProduct ? cat?.byPid.get(p.tcgProduct) : null;
  if (!cat || !c) return p;
  const set = setOf(cat, c);
  if (set.jp !== (p.lang === "JP")) return { ...p, tcgProduct: null, market: null, priceAsOf: "" };
  return {
    ...p,
    illustrator: artistOf(cat, c) || p.illustrator,
    market: realPrice(c.market) || null,
    priceAsOf: cat.asOf,
    release: set.date,
  };
}
interface Profile {
  references: Vector[];
  missing: Set<string>;
  names: Set<string>;
  artists: Set<string>;
  styles: Set<string>;
  likes: Set<string>;
  budget: number;
}
function profile(
  cards: readonly Card[],
  picks: readonly PickCard[],
  cat: Catalog,
  index?: ArtIndex | null,
): Profile {
  const references: Vector[] = [];
  function add(id?: string) {
    if (!index || !id || references.length >= 12) return;
    const v = vectorFor(index, id);
    if (v) references.push(v);
  }
  for (const p of picks) if (p.feedback === "more" && p.status === "new") add(printKey(p));
  const names = new Set<string>(),
    artists = new Set<string>(),
    styles = new Set<string>(),
    likes = new Set<string>();
  let budget = Infinity;
  for (const c of [...cards].sort((a, b) => b.addedAt.localeCompare(a.addedAt))) {
    for (const sp of speciesOf(c.name)) names.add(sp);
    const row = cat.byPid.get(pidOf(c) ?? 0);
    add(
      c.lang === "CN" ? byIdentity.get(gemIdentity(c)?.key)?.id : row ? "cat:" + String(row.pid) : undefined,
    );
    const a =
      c.lang === "CN" ? byIdentity.get(gemIdentity(c)?.key)?.illustrator : row ? artistOf(cat, row) : "";
    if (a) artists.add(a);
  }
  for (const p of picks) {
    if (p.feedback === "more" && p.status === "new") {
      if (p.illustrator) likes.add(p.illustrator);
      for (const sp of speciesOf(p.name)) names.add(sp);
    }
    if (p.status !== "passed") continue;
    if (p.feedback === "style" && p.illustrator) styles.add(p.illustrator);
    if (p.feedback === "price" && p.market && p.priceAsOf) budget = Math.min(budget, p.market);
  }
  const held = new Set(cards.flatMap((c) => speciesOf(c.name).map(speciesKey)));
  const missing = withLines(held);
  for (const member of held) missing.delete(member);
  return { references, missing, names, artists, styles, likes, budget };
}
const gemPick = (g: GemCard, coll: string, reason: string, score: number): PickCard => ({
  ...parsePick("auto:" + coll + ":" + g.id, { ...g, coll, reason, batch: 0, lang: "CN" }, g),
  auto: true,
  score,
  release: g.gem.date,
  preview: g.gem.preview,
});
const gemRows = gems.map((g, i) => ({ g, i, species: speciesOf(g.name) }));

/** Keep one representative per illustration in the daily feed, not in the underlying catalog. */
export function distinct(picks: PickCard[]) {
  const seen = new Set<string>();
  return picks.filter((p) => {
    const k = artKey(p) + (p.status === "passed" ? ":passed:" + p.id : "");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
export function dailyPicks(
  input: RefillInput,
  refill: PickCard[],
  previews: readonly UpcomingRow[],
  order: readonly string[],
  depth: ReadonlyMap<string, number>,
) {
  const { catalog, collections, cards, day, picks, recent } = input;
  const profiles = new Map<string, Profile>();
  const previous = new Map(order.map((id, i) => [id, i]));
  const taken = new Set(picks.map(printKey));
  const pool = [...picks, ...refill];
  for (const coll of [...collections, WILDCARDS]) {
    const wild = coll === WILDCARDS;
    const title = titleIntent(coll, catalog);
    const taste = profile(
      wild ? cards : cards.filter((c) => c.collections.includes(coll)),
      picks.filter((p) => p.coll === coll),
      catalog,
      input.art,
    );
    profiles.set(coll, taste);
    const choices: PickCard[] = [];
    for (const { g, i, species } of gemRows) {
      if (taken.has(g.id)) continue;
      const speciesMatch = species.some((n) => taste.names.has(n));
      const artist = taste.artists.has(g.illustrator) || taste.likes.has(g.illustrator);
      const explicit =
        title.explicit &&
        title.era === undefined &&
        species.some((sp) =>
          title.accepts(sp, g.illustrator, g.set, "CN", g.rarity, g.gem.finish === "Full art"),
        );
      const v = input.art && taste.references.length ? vectorFor(input.art, g.id) : undefined;
      let affinity = 0;
      if (v) for (const ref of taste.references) affinity = Math.max(affinity, likeness(v, ref));
      const close = affinity >= 0.62 && affinity < 0.96;
      if (!wild && (title.explicit ? !explicit : !speciesMatch && !close)) continue;
      if (affinity >= 0.96 && !explicit) continue;
      if (!close && !explicit && !speciesMatch && !artist && !g.gem.preview && g.gem.finish !== "Full art")
        continue;
      const reason = explicit
        ? "Chinese printing · " + coll
        : close
          ? "Similar art · " + coll
          : speciesMatch
            ? "Another " + g.name + " in Chinese"
            : artist
              ? "Art by " + g.illustrator
              : g.gem.preview
                ? "Gem Pack preview"
                : "Chinese full art";
      const score =
        (speciesMatch ? 4 : artist ? 3 : 1) +
        (close ? 4 * affinity : 0) +
        (g.gem.finish === "Full art" ? 2.6 : 0) +
        dayHash(i, day);
      const p = gemPick(g, coll, reason, score);
      if (!isPickAdded(cards, p)) choices.push(p);
    }
    const groups = new Set<string>();
    const amount = Math.max(4, Math.ceil((depth.get(coll) ?? 0) / 3));
    const ordered = choices.sort(
      (a, b) =>
        Number(previous.has(b.id)) - Number(previous.has(a.id)) ||
        Number(recent?.has(artKey(a)) ?? false) - Number(recent?.has(artKey(b)) ?? false) ||
        (b.score ?? 0) - (a.score ?? 0),
    );
    const preview = wild ? ordered.find((p) => p.preview && !recent?.has(artKey(p))) : null;
    if (preview) ordered.unshift(preview);
    for (const p of ordered) {
      const k = artKey(p);
      if (groups.has(k)) continue;
      groups.add(k);
      pool.push(p);
      taken.add(printKey(p));
      if (groups.size >= amount) break;
    }
  }
  for (const row of previews) {
    if (!row.source || !row.number || !hasMatchingPreviewImage(row, catalog)) continue;
    pool.push({
      ...parsePick(row.id, { ...row, coll: WILDCARDS, img: row.image, reason: "Unofficial preview" }),
      preview: true,
      revealId: row.id,
      release: row.published,
    });
  }
  const art = fullArtCards(catalog);
  const dates = sanitizedDates(catalog);
  const ranked = pool
    .map((p) => {
      const item = p.tcgProduct ? catalog.byPid.get(p.tcgProduct) : null;
      const release = item ? dates[item.set] : p.release;
      const profile = profiles.get(p.coll);
      const familiar = speciesOf(p.name).some((n) => profile?.names.has(n));
      const byArtist = profile?.artists.has(p.illustrator);
      const gap =
        p.coll !== WILDCARDS && speciesOf(p.name).some((sp) => profile?.missing.has(speciesKey(sp)));
      const preview =
        !!p.preview ||
        (!!release &&
          release > day &&
          catalog.upcoming.some((s) => s.name === p.set && s.jp === (p.lang === "JP") && s.date === release));
      const age = (Date.parse(day) - Date.parse(release ?? "")) / 86400000;
      const fresh = preview || (age >= 0 && age < 45);
      const usd = p.market && p.market > 0 && p.priceAsOf && p.lang !== "CN" ? p.market : null;
      const value = !!usd && usd <= 10;
      const repeat = recent?.has(artKey(p));
      const penalty = !!profile?.styles.has(p.illustrator) || (usd && profile && usd >= profile.budget);
      const full = p.gemCard ? p.gemCard.gem.finish === "Full art" : item && art.has(item);
      const score =
        (p.score ?? (familiar || byArtist ? 3.5 : 1) + (full ? 2.6 : 0)) +
        (byArtist ? 1 : 0) +
        (gap ? 1 : 0) +
        (profile?.likes.has(p.illustrator) ? 3 : 0) +
        (fresh ? 0.65 : 0) +
        (value ? 0.4 : 0) -
        (penalty ? 5 : 0) -
        (repeat ? 6 : 0) +
        dayHash(p.tcgProduct ?? p.rank, day) * 0.55;
      return {
        available: p.status === "new" && !isPickAdded(cards, p),
        key: artKey(p),
        p: { ...p, release, preview, reason: gap ? "Missing evolution · " + p.coll : p.reason },
        score,
        gap,
        fresh,
        value,
        penalty,
        repeat,
      };
    })
    .sort((a, b) => b.score - a.score);
  const result: PickCard[] = [];
  const seen = new Set<string>(),
    names = new Map<string, number>(),
    artists = new Map<string, number>();
  // Interleave discovery among strong matches. Empty lanes fall through to the next match.
  for (let i = 0; i < Math.min(24, pool.length); i++) {
    const lane = i % 8;
    const fit = (v: (typeof ranked)[number]) =>
      lane === 1
        ? v.gap
        : lane === 2
          ? v.fresh
          : lane === 4
            ? v.value
            : lane === 5
              ? v.p.lang === "CN"
              : lane === 6
                ? v.p.coll === WILDCARDS
                : lane === 7
                  ? v.p.lang === "JP"
                  : true;
    const best = (strict: boolean, matchLane = true) => {
      let top = -Infinity,
        at = -1;
      ranked.forEach((v, j) => {
        const { p, score } = v;
        if (!v.available || seen.has(v.key) || (strict && ((matchLane && !fit(v)) || v.penalty || v.repeat)))
          return;
        const adjusted = score - (names.get(p.name) ?? 0) * 4 - (artists.get(p.illustrator) ?? 0) * 1.8;
        if (adjusted > top) {
          top = adjusted;
          at = j;
        }
      });
      return at;
    };
    const slot = best(true);
    const other = slot < 0 ? best(true, false) : slot;
    const at = other < 0 ? best(false) : other;
    if (at < 0) break;
    const v = ranked.splice(at, 1)[0];
    if (!v) break;
    const p = v.p;
    seen.add(artKey(p));
    names.set(p.name, (names.get(p.name) ?? 0) + 1);
    if (p.illustrator) artists.set(p.illustrator, (artists.get(p.illustrator) ?? 0) + 1);
    result.push(p);
  }
  return [...result, ...ranked.map((v) => v.p)].sort(
    (a, b) => (previous.get(a.id) ?? Infinity) - (previous.get(b.id) ?? Infinity),
  );
}
