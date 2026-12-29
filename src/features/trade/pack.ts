import { get, set } from "idb-keyval";
import { tcgImage } from "~/lib/images";
import { gems } from "../explore/gems/catalog";
import { gemIdentity } from "../explore/gems/prices";
import { TRADE_LIMIT, type TradeCard } from "./shortlist";

const STORE = "wl-trade-faces:v1";
const MAX_BYTES = 2 * 1024 * 1024;
const byImage = new Map(gems.map((card) => [card.img, gemIdentity(card)?.key]));
// The saved card can also point at a user photo or pasted URL. Only download a
// checklist-confirmed Gem or the thumbnail of the pinned TCGplayer product.
export function approvedImage(c: TradeCard) {
  if (!c.image) return null;
  if (c.lang === "CN") {
    const key = byImage.get(c.image);
    return key && key === gemIdentity(c)?.key ? c.image : null;
  }
  return c.product && c.product > 0 && Number.isSafeInteger(c.product) && c.image === tcgImage(c.product)
    ? c.image
    : null;
}

export function faceKey(c: TradeCard) {
  return JSON.stringify([c.id, c.product, c.lang, c.set, c.name, c.number, c.identityVariant, c.image]);
}
interface Face {
  type: string;
  bytes: ArrayBuffer;
}
type Pack = Map<string, Face>;

async function valid(face: Face) {
  if (
    !/^image\/(png|jpeg|webp)$/i.test(face.type) ||
    !face.bytes.byteLength ||
    face.bytes.byteLength > MAX_BYTES
  )
    return false;
  const src = URL.createObjectURL(new Blob([face.bytes], { type: face.type }));
  try {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image.naturalWidth >= 100 && image.naturalHeight > image.naturalWidth;
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(src);
  }
}

async function download(src: string, signal: AbortSignal) {
  // Force a readable response rather than reuse an opaque Workbox image hit.
  const url = src.startsWith("https://tcgplayer-cdn.tcgplayer.com/") ? src + "?image-retry=1" : src;
  const reply = await fetch(url, {
    mode: "cors",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    signal,
  });
  if (!reply.ok || reply.type === "opaque" || Number(reply.headers.get("content-length")) > MAX_BYTES) return;
  const type = reply.headers.get("content-type")?.split(";")[0] ?? "";
  const face = { type, bytes: await reply.arrayBuffer() };
  return (await valid(face)) ? face : undefined;
}

export async function readPack(cards: readonly TradeCard[]) {
  const stored = await get<Pack>(STORE);
  const found: Pack = new Map();
  if (!(stored instanceof Map)) return found;
  for (const c of cards.slice(0, TRADE_LIMIT)) {
    const key = faceKey(c);
    const face = stored.get(key);
    if (face && approvedImage(c) && (await valid(face))) found.set(key, face);
  }
  return found;
}
export async function prepare(
  cards: readonly TradeCard[],
  signal: AbortSignal,
  onProgress: (n: number) => void,
) {
  const limited = cards.slice(0, TRADE_LIMIT);
  const pack = await readPack(limited);
  for (const [i, c] of limited.entries()) {
    if (signal.aborted) return;
    const src = approvedImage(c);
    const key = faceKey(c);
    if (src && !pack.has(key)) {
      const controller = new AbortController();
      const stop = () => controller.abort();
      signal.addEventListener("abort", stop);
      const timer = setTimeout(stop, 8000);
      try {
        const face = await download(src, controller.signal);
        if (face) pack.set(key, face);
      } catch {
        /* An unavailable or unreadable face stays text-only. */
      } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", stop);
      }
    }
    onProgress(i + 1);
  }
  // One atomic replacement keeps the total bounded even as the pins change.
  if (!signal.aborted) await set(STORE, pack);
}
