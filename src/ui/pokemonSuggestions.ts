import species from "~/features/explore/recs/species.json";
import { speciesKey, withLines } from "~/features/explore/recs/taste";

function key(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/♀/g, "f")
    .replace(/♂/g, "m")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

// The EN and JP catalog uses English names with straight apostrophes and no accents.
function catalogName(name: string) {
  return name
    .replace(/’/g, "'")
    .replace(/♀/g, " F")
    .replace(/♂/g, " M")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const names = (species as [string, string, string][]).map(([name, jp, cn]) => ({
  name,
  jp,
  cn,
  value: catalogName(name),
  id: speciesKey(name),
  keys: [name, jp, cn].map(key),
}));
type Entry = (typeof names)[number];
export interface Suggestion {
  name: string;
  value: string;
  alias?: string;
  kind: "Match" | "Name" | "Close match" | "Evolution line";
}

// Bounded edit distance with adjacent swaps (e.g. "charmadner"). Only Latin
// queries use fuzzy matching. Short names and non-Latin aliases stay literal.
function distance(a: string, b: string, limit: number) {
  if (Math.abs(a.length - b.length) > limit) return Infinity;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let older = prev;
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let min = i;
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(
        (prev[j] ?? Infinity) + 1,
        (row[j - 1] ?? Infinity) + 1,
        (prev[j - 1] ?? Infinity) + Number(a[i - 1] !== b[j - 1]),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d = Math.min(d, (older[j - 2] ?? Infinity) + 1);
      row.push(d);
      min = Math.min(min, d);
    }
    if (min > limit) return Infinity;
    older = prev;
    prev = row;
  }
  return prev[b.length] ?? Infinity;
}

export function pokemonSuggestions(raw: string, available?: (name: string) => boolean): Suggestion[] {
  if (raw.length > 32 || /[#/]/.test(raw)) return [];
  const q = key(raw);
  if (q.length < 2 || !/\p{L}/u.test(q)) return [];
  const hits: Entry[] = [];
  const exact: Entry[] = [];
  const fuzzy: { entry: Entry; edits: number }[] = [];
  const limit = q.length >= 8 ? 2 : 1;
  const latin = /^[a-z]{4,}$/.test(q);
  for (const entry of names) {
    if (entry.keys.includes(q)) exact.push(entry);
    else if (entry.keys.some((k) => k.startsWith(q))) hits.push(entry);
  }
  if (latin && !hits.length && !exact.length) {
    for (const entry of names) {
      const edits = distance(q, entry.id, limit);
      if (edits <= limit) fuzzy.push({ entry, edits });
    }
  }
  hits.sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name));
  fuzzy.sort((a, b) => a.edits - b.edits);
  const out: Suggestion[] = [];
  const add = (entry: Entry, kind: Suggestion["kind"]) => {
    if (out.some((x) => x.name === entry.name) || (available && !available(entry.value))) return;
    const alias = /\p{Script=Katakana}/u.test(q)
      ? entry.jp
      : /\p{Script=Han}/u.test(q)
        ? entry.cn
        : undefined;
    out.push({ name: entry.name, value: entry.value, alias, kind });
  };
  for (const entry of exact) add(entry, "Match");
  for (const entry of hits) {
    if (out.length >= 6) break;
    add(entry, "Name");
  }
  for (const { entry } of fuzzy) {
    if (out.length >= 3) break;
    add(entry, "Close match");
  }
  // Expand only an unambiguous lead. Eevee gets all eight branches.
  const lead =
    exact[0] ??
    (hits.length === 1
      ? hits[0]
      : !hits.length && fuzzy[0]?.edits !== fuzzy[1]?.edits
        ? fuzzy[0]?.entry
        : undefined);
  if (lead) {
    const line = withLines([lead.id]);
    for (const entry of names) if (line.has(entry.id) && entry !== lead) add(entry, "Evolution line");
  }
  return out;
}
