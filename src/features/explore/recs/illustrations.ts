import { patternBaseArt } from "~/lib/images";
import groups from "./illustrations.json";

// A visual hint for browsing only. Never use this key in a price, lookup or write.
const byPrint = new Map<string, string[]>();
const key = (id: string | number) => (typeof id === "number" ? "cat:" + String(id) : id);
for (const group of groups) {
  const ids = group.map(key);
  for (const id of ids) byPrint.set(id, ids);
}
export function illustration(id: string) {
  return byPrint.get(id)?.[0] ?? id;
}
export function printings(id: string) {
  return byPrint.get(id) ?? [id];
}
// Include the existing hand-verified stamp/foil mappings even without a scan.
for (const [id, base] of Object.entries({
  ...patternBaseArt(),
  // Visually checked Eevee by Souichirou Gunjima, VMAX Climax 210 & Brilliant Stars TG11.
  "571462": 264218,
})) {
  const name = "cat:" + id;
  const original = key(base);
  if (illustration(name) === illustration(original)) continue;
  const merged = [...printings(original), ...printings(name)];
  for (const item of merged) byPrint.set(item, merged);
}
export function basePid(pid: number) {
  return patternBaseArt()[String(pid)] ?? pid;
}
