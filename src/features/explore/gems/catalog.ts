import type { LiveCard } from "../tcgdex";
import { packs, volume } from "./packs";
import printings from "./printings.json";

export interface GemCard extends LiveCard {
  img: string;
  gem: NonNullable<LiveCard["gem"]>;
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\p{M}’'#.\s-]/gu, "")
    .toLowerCase();

// tools/import-gems.py checks the exact artwork filename against the two-part number.
// These are separate from TCGplayer products and never receive a synthetic numeric pid.
export const gems: GemCard[] = packs.flatMap(({ code, date, preview }) => {
  const v = volume(code);
  const cdn =
    code === "CBB8C"
      ? "https://pikapanda.nl/cdn/shop/files/"
      : "https://cdn.shopify.com/s/files/1/0778/0515/8538/files/";
  return printings
    .filter((row) => row[0] === v)
    .map((row) => {
      const [, number, name, chinese, illustrator, rarity, finish, file] = row as [
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
      ];
      return {
        id: `gem:${code}-${number.slice(0, 5).replace(" ", "")}`,
        name,
        number,
        illustrator,
        rarity,
        img: cdn + file,
        set: `Gem Pack Vol. ${v}`,
        setId: code,
        gem: { chinese, finish, date, preview: !!preview },
        jp: false,
        pid: null,
        market: null,
        low: null,
        upd: "",
      };
    })
    .sort((a, b) => b.number.localeCompare(a.number));
});

const index = gems.map((d) =>
  fold([d.name, d.gem.chinese, d.illustrator, d.gem.finish, d.rarity, d.set, d.setId + d.number].join("|")),
);

export const finishes = [...new Set(gems.map((d) => d.gem.finish))].sort();

export function gemRows(code: string, query: string, finish: string) {
  const terms = query
    .trim()
    .replace(/\b(\d{2})\s+(\d{2})(?=\/|\b)/g, "$1$2")
    .split(/\s+/)
    .map(fold);
  return gems.filter(
    (d, i) =>
      (code === "all" || code === d.setId) &&
      (!finish || finish === d.gem.finish) &&
      terms.every((t) => index[i]?.includes(t)),
  );
}
