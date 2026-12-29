import { artKey } from "./identity";
import { strArray, isRecord, num, str } from "~/lib/json";
import { createPersistedStore } from "~/lib/store";
import type { KeptPick } from "../refill";
import type { PickCard } from "../picks";

/** Refill picks shown on a day. Saved, so reopening the app the same day shows the same picks. */
export const FEED_VERSION = 3;
interface Shown {
  day: string;
  picks: KeptPick[];
  order?: string[];
  version?: number;
  seen?: string[];
  yesterday?: string[];
}

function parse(raw: string | null): Shown {
  try {
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (!isRecord(v) || !Array.isArray(v.picks)) return { day: "", picks: [] };
    const picks = v.picks.flatMap((p): KeptPick[] => {
      if (!isRecord(p)) return [];
      const coll = str(p.coll);
      const pid = num(p.pid);
      return coll && pid ? [{ coll, pid, reason: str(p.reason) ?? "" }] : [];
    });
    return {
      day: str(v.day) ?? "",
      picks: v.version === FEED_VERSION ? picks : [],
      version: FEED_VERSION,
      order: v.version === FEED_VERSION ? strArray(v.order) : [],
      seen: strArray(v.seen),
      yesterday: strArray(v.yesterday),
    };
  } catch {
    return { day: "", picks: [] };
  }
}

export const shownStore = createPersistedStore<Shown>("poke-cards:shown-picks", parse, JSON.stringify);

const NONE: readonly KeptPick[] = Object.freeze([]);

/** The refill picks to keep today: those shown earlier today, oldest first. Stable when there are none. */
export const keptToday = (s: Shown, day: string): readonly KeptPick[] => (s.day === day ? s.picks : NONE);

/** Remembers the refill picks on screen, so a pass, an add or newly loaded art doesn't reshuffle them. */
export function rememberShown(picks: readonly PickCard[], day: string, { orderOnly = false } = {}): void {
  shownStore.set((prev) => {
    const kept = prev.day === day ? prev.picks : [];
    const known = new Set(kept.map((k) => `${k.coll}|${String(k.pid)}`));
    const fresh = picks.flatMap((p): KeptPick[] =>
      p.auto && p.tcgProduct && !known.has(`${p.coll}|${String(p.tcgProduct)}`)
        ? [{ coll: p.coll, pid: p.tcgProduct, reason: p.reason }]
        : [],
    );
    const same = prev.day === day;
    const knownOrder = same ? (prev.order ?? []) : [];
    const ordered = new Set(knownOrder);
    const seen = new Set(same ? prev.seen : []);
    for (const p of picks) {
      ordered.add(p.id);
      if (!orderOnly && p.status === "new" && seen.size < 96) seen.add(artKey(p));
    }
    if (same && !fresh.length && ordered.size === knownOrder.length && seen.size === prev.seen?.length)
      return prev;
    return {
      day,
      version: FEED_VERSION,
      picks: [...kept, ...fresh],
      order: [...ordered],
      seen: [...seen],
      yesterday: same ? prev.yesterday : prev.seen,
    };
  });
}
