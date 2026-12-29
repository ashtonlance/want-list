import type { Card } from "../cards/types";
import type { PriceHistory } from "../cards/history";
import { isGot, pidOf } from "../cards/pricing";
import { formatMoney, formatDate } from "~/lib/format";

// A gap in a history file is not evidence that a printing used to be unavailable.
// Only describe observations, never infer stock, and don't cross finishes.
export function changesToday(cards: readonly Card[], history: PriceHistory, day: string) {
  const index = history.days.indexOf(day);
  if (index < 0) return [];
  const seen = new Set<string>();
  return cards
    .flatMap((card) => {
      const pid = pidOf(card);
      const quote = card.tcg;
      if (!pid || !quote?.sub || isGot(card) || card.lang === "CN" || quote.asOf !== day) return [];
      const key = String(pid) + ":" + quote.sub;
      const series = history.items[String(pid)]?.[quote.sub];
      const cents = series?.[index];
      if (!series || !cents || !quote.market || Math.round(quote.market * 100) !== cents || seen.has(key))
        return [];
      seen.add(key);
      const previous = history.days[index - 1];
      const last = series[index - 1];
      const current = formatMoney(cents / 100);
      const released = history.released[String(pid)] === day;
      const first = index >= 3 && series.slice(0, index).every((v) => v === null);
      const drop = last && previous && last > cents && cents <= last * 0.9;
      const reason = released
        ? "Release date today · " + current
        : first
          ? "First quote in tracked history · " + current
          : drop
            ? formatMoney(last / 100) + " on " + formatDate(previous) + " → " + current
            : "";
      return reason ? [{ card, reason }] : [];
    })
    .sort((a, b) => Number(b.card.priority) - Number(a.card.priority))
    .slice(0, 6);
}
