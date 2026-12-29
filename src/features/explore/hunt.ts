import { storage } from "~/lib/storage";

const key = "last-comparison-v1";
interface Anchor {
  seed: string;
  name: string;
  result: string;
  offset: number;
}
const returns = new Map<string, Anchor>();
let pending: Anchor | undefined;

function entry(id: string) {
  const state = window.history.state as { __TSR_key?: string } | null;
  return (state?.__TSR_key ?? location.href) + "|" + id;
}

export function remember(seed: string, name: string, id: string, result: string, offset: number) {
  const item = { seed, name, result, offset };
  returns.set(entry(id), item);
  if (returns.size > 30) returns.delete([...returns.keys()][0] ?? "");
  if (/^(cat|gem):/.test(seed)) storage.set(key, JSON.stringify(item));
}
export function lastComparison(): Anchor | undefined {
  try {
    const a = JSON.parse(storage.get(key) ?? "null") as Anchor | null;
    if (
      a &&
      typeof a.name === "string" &&
      typeof a.result === "string" &&
      Number.isFinite(a.offset) &&
      /^(cat|gem):/.test(a.seed)
    )
      return a;
  } catch {
    /* Ignore a damaged local bookmark. */
  }
  return undefined;
}
export function resume(item: Anchor) {
  pending = item;
}
export function restore(id: string) {
  return pending?.seed === id ? pending : returns.get(entry(id));
}
export function forget(id: string) {
  if (pending?.seed === id) pending = undefined;
  returns.delete(entry(id));
}
