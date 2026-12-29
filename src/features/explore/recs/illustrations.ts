import groups from "./illustrations.json";
import { baseArtwork, tcgImage } from "~/lib/images";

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
export function basePid(pid: number) {
  const src = baseArtwork(tcgImage(pid));
  return src ? Number(/product\/(\d+)/.exec(src)?.[1]) || pid : pid;
}
