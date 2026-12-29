import { pidOf } from "~/features/cards/pricing";
import type { Card } from "~/features/cards/types";
import type { LiveCard } from "./tcgdex";

type Wanted = Pick<LiveCard, "pid" | "name" | "number" | "set" | "jp"> &
  Partial<Pick<LiveCard, "gem" | "rarity">>;

const key = (c: Pick<Card, "name" | "set" | "number" | "lang">) =>
  JSON.stringify([
    c.lang,
    c.name.trim().toLowerCase(),
    c.set.trim().toLowerCase(),
    c.number
      .trim()
      .replace(/^0+(?=\d)/, "")
      .toLowerCase(),
  ]);

/** A matching slug or illustration alone never establishes a printing. */
export function listLookup(cards: readonly Card[]): (d: Wanted) => Card | null {
  const byPid = new Map<string, Card[]>();
  const byKey = new Map<string, Card[]>();
  for (const c of cards) {
    const pid = pidOf(c);
    const map = pid && c.lang !== "CN" ? byPid : byKey;
    const k = map === byPid ? c.lang + String(pid) : key(c);
    const group = map.get(k);
    if (group) group.push(c);
    else map.set(k, [c]);
  }
  return (d) => {
    const lang = d.gem ? "CN" : d.jp ? "JP" : "EN";
    const candidates =
      (d.pid ? byPid.get(lang + String(d.pid)) : undefined) ??
      (d.set && d.number && byKey.get(key({ ...d, lang })));
    if (!candidates) return null;
    const variant = d.gem ? `${d.rarity} · ${d.gem.finish}` : d.rarity;
    return (
      candidates.find(
        (c) => (!d.gem && !c.variant) || (!!variant && c.variant.toLowerCase() === variant.toLowerCase()),
      ) ?? null
    );
  };
}
