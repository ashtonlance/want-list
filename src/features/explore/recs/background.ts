import { catalogSource, type Catalog } from "../../catalog/catalog";
import type { ArtIndex } from "./art";
import type { Job, Request, Answer } from "./compute";

// Use immutable query snapshots as identities instead of hashing thousands of
// cards on every render. Results stay in memory and are shared by the grid and sheet.
let serial = 0;
const keys = new WeakMap<object, number>();
export function snapshot(value?: object | null) {
  if (!value) return 0;
  let key = keys.get(value);
  if (!key) keys.set(value, (key = ++serial));
  return key;
}

let worker: Worker | undefined,
  disabled = false;
let catalogKey = 0,
  artKey = 0;
const pending = new Map<number, { resolve: (result: Answer) => void; reject: (e: Error) => void }>();
function failed() {
  worker?.terminate();
  worker = undefined;
  disabled = true;
  for (const task of pending.values()) task.reject(new Error("Recommendation worker unavailable"));
  pending.clear();
}
function start() {
  const w = new Worker(new URL("./recommendations.worker.ts", import.meta.url), { type: "module" });
  w.onmessage = ({ data }: MessageEvent<{ id: number; answer: Answer }>) => {
    pending.get(data.id)?.resolve(data.answer);
    pending.delete(data.id);
  };
  w.onerror = failed;
  w.onmessageerror = failed;
  return w;
}
export async function runJob(catalog: Catalog, art: ArtIndex | null, job: Job, signal: AbortSignal) {
  signal.throwIfAborted();
  if (!disabled && typeof Worker !== "undefined") {
    const id = ++serial;
    const abort = () => {
      pending.get(id)?.reject(new DOMException("Cancelled", "AbortError"));
      pending.delete(id);
    };
    try {
      const w = (worker ??= start());
      const message: Request = { id, job };
      if (snapshot(catalog) !== catalogKey) message.catalog = catalogSource(catalog) ?? catalog;
      if (snapshot(art) !== artKey) message.art = art;
      signal.addEventListener("abort", abort, { once: true });
      const reply = new Promise<Answer>((resolve, reject) => {
        pending.set(id, { resolve, reject });
        w.postMessage(message);
      });
      catalogKey = snapshot(catalog);
      artKey = snapshot(art);
      return await reply;
    } catch {
      signal.throwIfAborted();
      pending.delete(id);
      failed();
    } finally {
      signal.removeEventListener("abort", abort);
    }
  }
  // Older browsers, offline shells missing a chunk, or a blocked Worker.
  const { compute } = await import("./compute");
  signal.throwIfAborted();
  return compute(catalog, art, job);
}
