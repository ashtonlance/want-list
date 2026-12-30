import { vectorFor, likeness, type Vector } from "./visual";
import type { ArtIndex } from "./art";
import { fullArtCards } from "~/features/catalog/rarity";
import { artistOf, type Catalog } from "~/features/catalog/catalog";
import { pidOf } from "~/features/cards/pricing";
import type { Card } from "~/features/cards/types";
import { hasMatchingPreviewImage, type UpcomingRow } from "~/features/upcoming/model";
import { gems, type GemCard } from "../gems/catalog";
import { gemIdentity } from "../gems/prices";
import { isPickAdded, parsePick, WILDCARDS, type PickCard } from "../picks";
import { withLines, speciesKey } from "./taste";
import { sanitizedDates } from "~/features/catalog/feed";
import { speciesOf } from "./features";
import { artKey, printKey } from "./identity";
export { artKey, printKey, distinct, currentPick } from "./identity";
import { titleIntent } from "./title";
import { sceneScore, namesScene } from "./look";
import { dayHash } from "./rank";
import type { RefillInput } from "../refill";

import { savedArtwork } from "~/features/cards/printingMatches";
import { printingFocus, DAILY_OPEN } from "./mix";
const byIdentity = new Map(gems.map((g) => [gemIdentity(g)?.key, g]));
interface Profile {
  references: Vector[];
  missing: Set<string>;
  names: Set<string>;
  artists: Set<string>;
  languages: Map<string, number>;
  positive: Vector[];
  negative: Vector[];
  scene: ReturnType<typeof sceneScore>;
  likes: Set<string>;
  budget: number;
}
function profile(
  cards: readonly Card[],
  picks: readonly PickCard[],
  cat: Catalog,
  coll: string,
  index?: ArtIndex | null,
): Profile {
  const references: Vector[] = [];
  function add(id?: string) {
    if (!index || !id || references.length >= 12) return;
    const v = vectorFor(index, id);
    if (v) references.push(v);
  }
  const feedback = picks
    .filter((p) => p.feedback)
    .sort((a, b) => (b.feedbackAt ?? "").localeCompare(a.feedbackAt ?? ""));
  for (const p of feedback) if (p.feedback === "more" && p.status === "new") add(printKey(p));
  const names = new Set<string>(),
    artists = new Set<string>(),
    languages = new Map<string, number>(),
    positive: Vector[] = [],
    negative: Vector[] = [],
    likes = new Set<string>();
  let budget = Infinity;
  for (const c of [...cards].sort((a, b) => b.addedAt.localeCompare(a.addedAt))) {
    languages.set(c.lang, (languages.get(c.lang) ?? 0) + 1);
    for (const sp of speciesOf(c.name)) names.add(sp);
    const row = cat.byPid.get(pidOf(c) ?? 0);
    add(
      c.lang === "CN" ? byIdentity.get(gemIdentity(c)?.key)?.id : row ? "cat:" + String(row.pid) : undefined,
    );
    const a =
      c.lang === "CN" ? byIdentity.get(gemIdentity(c)?.key)?.illustrator : row ? artistOf(cat, row) : "";
    if (a) artists.add(a);
  }
  for (const p of feedback) {
    const v = index && p.feedback ? vectorFor(index, printKey(p)) : undefined;
    if (p.feedback === "more" && p.status === "new") {
      if (v) positive.push(v);
      if (p.illustrator) likes.add(p.illustrator);
      for (const sp of speciesOf(p.name)) names.add(sp);
    }
    if (p.status !== "passed") continue;
    if (p.feedback === "style" && v) negative.push(v);
    if (p.feedback === "price" && p.market && p.priceAsOf) budget = Math.min(budget, p.market);
  }
  const held = new Set(cards.flatMap((c) => speciesOf(c.name).map(speciesKey)));
  const missing = withLines(held);
  for (const member of held) missing.delete(member);
  for (const [lang, total] of languages) languages.set(lang, total / (cards.length + 3));
  return {
    references,
    missing,
    names,
    artists,
    languages,
    positive,
    negative,
    scene: sceneScore(coll, index),
    likes,
    budget,
  };
}
// Evidence from several recent references beats one coincidental neighbor.
// Explicit likes and style passes have their own, local neighborhood.
export function affinity(v: Vector | undefined, refs: readonly Vector[]) {
  if (!v || !refs.length) return 0;
  let first = 0,
    second = 0,
    third = 0;
  for (const ref of refs) {
    const cos = likeness(v, ref);
    if (cos > first) {
      third = second;
      second = first;
      first = cos;
    } else if (cos > second) {
      third = second;
      second = cos;
    } else if (cos > third) third = cos;
  }
  return refs.length === 1
    ? first
    : refs.length === 2
      ? first * 0.7 + second * 0.3
      : first * 0.55 + second * 0.3 + third * 0.15;
}
function neighbor(v: Vector | undefined, refs: readonly Vector[]) {
  if (!v) return 0;
  let best = 0;
  for (const ref of refs) best = Math.max(best, likeness(v, ref));
  return Math.max(0, best - 0.43) * 9;
}
const gemPick = (g: GemCard, coll: string, reason: string, score: number): PickCard => ({
  ...parsePick("auto:" + coll + ":" + g.id, { ...g, coll, reason, batch: 0, lang: "CN" }, g),
  auto: true,
  score,
  release: g.gem.date,
  preview: g.gem.preview,
});
const gemRows = gems.map((g, i) => ({ g, i, species: speciesOf(g.name) }));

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
      coll,
      input.art,
    );
    profiles.set(coll, taste);
    const choices: PickCard[] = [];
    if (title.lang && title.lang !== "CN") continue;
    const scenic = namesScene(coll);
    const cnShare = taste.languages.get("CN") ?? 0;
    for (const { g, i, species } of gemRows) {
      if (taken.has(g.id)) continue;
      const speciesMatch = species.some((n) => taste.names.has(n));
      if (!wild && !title.explicit && !scenic && !taste.names.size && !taste.references.length) continue;
      const artist = taste.artists.has(g.illustrator) || taste.likes.has(g.illustrator);
      const explicit =
        title.explicit &&
        title.era === undefined &&
        species.some((sp) =>
          title.accepts(sp, g.illustrator, g.set, "CN", g.rarity, g.gem.finish === "Full art"),
        );
      const v = input.art && (taste.references.length || scenic) ? vectorFor(input.art, g.id) : undefined;
      const visual = affinity(v, taste.references);
      const scene = taste.scene(v);
      const close = visual >= 0.49 && visual < 0.96;
      if (scenic && scene < 1.5) continue;
      if (
        !wild &&
        (title.explicit ? !explicit : !speciesMatch && !close && scene < 1.5 && !artist && cnShare < 0.5)
      )
        continue;
      if (visual >= 0.96 && !explicit) continue;
      if (
        scene < 1.5 &&
        !close &&
        !explicit &&
        !speciesMatch &&
        !artist &&
        !g.gem.preview &&
        g.gem.finish !== "Full art"
      )
        continue;
      const reason = explicit
        ? "Chinese printing · " + coll
        : scene >= 1.5
          ? "Matches the scene · " + coll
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
        scene +
        visual * 4 +
        neighbor(v, taste.positive) -
        neighbor(v, taste.negative) +
        (g.gem.finish === "Full art" ? 2.6 : 0) +
        dayHash(i, day);
      const p = gemPick(g, coll, reason, score);
      if (!isPickAdded(cards, p)) choices.push(p);
    }
    const groups = new Set<string>();
    const amount =
      title.lang === "CN" || cnShare >= 0.5
        ? Math.max(12, depth.get(coll) ?? 0)
        : Math.max(4, Math.ceil((depth.get(coll) ?? 0) / 5));
    const ordered = choices.sort(
      (a, b) =>
        Number(previous.has(b.id)) - Number(previous.has(a.id)) ||
        Number(recent?.has(artKey(a)) ?? false) - Number(recent?.has(artKey(b)) ?? false) ||
        (b.score ?? 0) - (a.score ?? 0),
    );
    const preview = wild ? ordered.find((p) => p.preview && !recent?.has(artKey(p))) : null;
    if (preview) ordered.unshift(preview);
    let extras = 0;
    const preferNew = !printingFocus(coll, catalog);
    for (const p of ordered) {
      const k = artKey(p);
      if (groups.has(k)) continue;
      groups.add(k);
      pool.push(p);
      taken.add(printKey(p));
      if (preferNew && extras < DAILY_OPEN && savedArtwork(cards, p.gemCard ?? null, catalog)) extras++;
      if (groups.size >= amount + extras) break;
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
      const full = p.gemCard ? p.gemCard.gem.finish === "Full art" : item && art.has(item);
      const title = titleIntent(p.coll, catalog);
      const explicit =
        title.explicit &&
        speciesOf(p.name).some((n) => title.accepts(n, p.illustrator, p.set, p.lang, p.rarity, !!full));
      const direct = speciesOf(p.name).some((n) => title.direct?.has(speciesKey(n)));
      const vector = input.art ? vectorFor(input.art, printKey(p)) : undefined;
      const scene = profile?.scene(vector) ?? 0;
      const visual = profile ? affinity(vector, profile.references) : 0;
      const share = profile?.languages.get(p.lang) ?? 0;
      // Retrieval scores use different units. Only retain a bounded hint from
      // the EN/JP taste model; score all languages on the same evidence here.
      const evidence = p.gemCard ? 0 : Math.min(1.5, (p.score ?? 0) * 0.1);
      const penalty = usd && profile && usd >= profile.budget ? 4 : 0;
      const score =
        evidence +
        (explicit ? (title.artist ? 5 : 3) : 0) +
        (direct ? 1.8 : 0) +
        Math.min(4, scene) * 1.65 +
        (familiar ? 1.45 : 0) +
        (byArtist ? 0.7 : 0) +
        (gap ? 1.2 : 0) +
        Math.max(0, visual - 0.27) * 7 +
        (full ? 2.6 : 0) +
        (profile ? neighbor(vector, profile.positive) - neighbor(vector, profile.negative) : 0) +
        (profile?.likes.has(p.illustrator) ? 0.45 : 0) +
        share * 2 +
        (p.lang === "CN" && !title.lang && share < 0.5 ? -0.8 : 0) +
        (fresh ? 0.48 : 0) +
        (value ? 0.42 : 0) -
        penalty -
        (repeat ? 8 : 0) +
        dayHash(p.tcgProduct ?? p.rank, day) * 0.45;
      return {
        // Don't let an alternate consume the leading diversity slots. Keep
        // the exact candidate in the pool for language and printing searches.
        available:
          (printingFocus(p.coll, catalog) || !savedArtwork(cards, p.gemCard ?? p.tcgProduct, catalog)) &&
          p.status === "new" &&
          !isPickAdded(cards, p),
        key: artKey(p),
        p: { ...p, release, preview, reason: gap ? "Missing evolution · " + p.coll : p.reason },
        score,
        vector,
        fresh,
        value,
      };
    })
    .sort((a, b) => b.score - a.score);
  const result: PickCard[] = [];
  const seen = new Set<string>(),
    names = new Map<string, number>(),
    artists = new Map<string, number>();
  // Nudge close calls towards variety without ever forcing a weak lane.
  const used = new Set<string>();
  const pictured = new Map<string, Vector[]>();
  const subject = (p: PickCard) => p.name + "|" + p.illustrator;
  for (let i = 0; i < Math.min(36, pool.length); i++) {
    let top = -Infinity,
      at = -1;
    for (let j = 0; j < ranked.length; j++) {
      const v = ranked[j];
      if (!v || !v.available || seen.has(v.key)) continue;
      if (v.score + 1 < top) break;
      const p = v.p;
      const variety =
        (used.has(p.coll) ? 0 : 0.35) +
        (used.has(p.lang) ? 0 : 0.28) +
        (v.fresh && !used.has("fresh") ? 0.16 : 0) +
        (v.value && !used.has("value") ? 0.12 : 0);
      // Some cross-language reprints have no verified illustration group.
      // Space visual near-twins apart, but never merge their identities or
      // hide either printing on the strength of a visual guess.
      const vector = v.vector;
      const similar =
        vector && p.illustrator && pictured.get(subject(p))?.some((other) => likeness(vector, other) >= 0.72);
      const adjusted =
        v.score +
        variety -
        (similar ? 3 : 0) -
        Math.min(2.1, (names.get(p.name) ?? 0) * 1.05) -
        Math.min(1.2, (artists.get(p.illustrator) ?? 0) * 0.45);
      if (adjusted > top) {
        top = adjusted;
        at = j;
      }
    }
    if (at < 0) break;
    const v = ranked.splice(at, 1)[0];
    if (!v) break;
    const p = v.p;
    used.add(p.coll);
    used.add(p.lang);
    if (v.fresh) used.add("fresh");
    if (v.value) used.add("value");
    seen.add(artKey(p));
    names.set(p.name, (names.get(p.name) ?? 0) + 1);
    if (p.illustrator) artists.set(p.illustrator, (artists.get(p.illustrator) ?? 0) + 1);
    if (v.vector && p.illustrator) {
      const key = subject(p);
      const prior = pictured.get(key) ?? [];
      prior.push(v.vector);
      pictured.set(key, prior);
    }
    result.push(p);
  }
  return [...result, ...ranked.map((v) => v.p)].sort(
    (a, b) => (previous.get(a.id) ?? Infinity) - (previous.get(b.id) ?? Infinity),
  );
}
