import type { Card } from "~/features/cards/types";
import type { PickCard } from "../picks";

export const DAILY_OPEN = 12;

// Only the mixed recommendation view has a discovery budget. Keep the
// complete ranked pool for explicit searches, language filters and history.
export function chineseFocus(cards: readonly Card[]) {
  return cards.length >= 3 && cards.filter((c) => c.lang === "CN").length / cards.length >= 0.6;
}
export function mixedPage(picks: PickCard[], focused: boolean) {
  if (focused) return picks;
  const out: PickCard[] = [];
  let last = -6;
  for (const p of picks) {
    if (p.lang === "CN") {
      if (out.length - last < 6) continue;
      last = out.length;
    }
    out.push(p);
  }
  return out;
}
