import type { Catalog } from "~/features/catalog/catalog";
import type { Card } from "~/features/cards/types";
import facesUrl from "./engine/faces.bin?url";
import { canvas, context, release } from "./engine/image";
import { getWorker } from "./engine/ocr";
import type { Frame } from "./engine/outline";
import type { VisualRead } from "./engine/visual";
import { rankVisual } from "./rank";
import { indexFor, readPocket } from "./read";
import { cardFrom } from "./shot";
import { grow, type Rect, type ScanResult, type Size } from "./single";

function sample(crop: HTMLCanvasElement, guide: Rect): Frame {
  const height = Math.min(360, crop.height);
  const width = Math.round((crop.width * height) / crop.height);
  const small = canvas(width, height);
  try {
    const ctx = context(small, { willReadFrequently: true });
    ctx.drawImage(crop, 0, 0, width, height);
    const sx = width / crop.width,
      sy = height / crop.height;
    return {
      width,
      height,
      data: ctx.getImageData(0, 0, width, height).data,
      guide: { x: guide.x * sx, y: guide.y * sy, w: guide.w * sx, h: guide.h * sy },
    };
  } finally {
    release(small);
  }
}

async function within<T>(work: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}

// One worker per open scanner and one shutter operation at a time. Failure or a
// slow first download leaves the existing text reader available on the same shot.
export function createReader(cat: Catalog) {
  let closed = false;
  const isClosed = () => closed;
  let worker: Worker | null = null;
  let reply: ((result: VisualRead | null) => void) | undefined;
  let started: (value: boolean) => void;
  const ready = new Promise<boolean>((resolve) => {
    started = resolve;
  });
  const stop = () => {
    worker?.terminate();
    worker = null;
    started(false);
    reply?.(null);
  };
  try {
    worker = new Worker(new URL("./engine/visual.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<"ready" | "failed" | VisualRead>) => {
      if (data === "ready") started(true);
      else if (data === "failed") stop();
      else reply?.(data);
    };
    worker.onerror = stop;
    worker.onmessageerror = stop;
    worker.postMessage(new URL(facesUrl, document.baseURI).href);
  } catch {
    stop();
  }

  async function lookup(crop: HTMLCanvasElement, box: Rect): Promise<VisualRead | null> {
    // A slow download may still finish in time for the next shot. Only stop
    // the worker on a processing timeout (a late reply could cross shots).
    if (!(await within(ready, 4000)) || !worker) return null;
    const frame = sample(crop, box);
    const pending = new Promise<VisualRead | null>((resolve) => {
      reply = resolve;
    });
    try {
      worker.postMessage(frame, [frame.data.buffer]);
      const result = await within(pending, 2000);
      if (!result) stop();
      return result;
    } catch {
      stop();
      return null;
    } finally {
      reply = undefined;
    }
  }

  async function read(
    src: CanvasImageSource,
    size: Size,
    guide: Rect,
    cards: readonly Card[] = [],
  ): Promise<ScanResult> {
    // Freeze the frame before awaiting the worker. Keep a bounded, sharper copy
    // for text fallback, so moving the camera cannot change the result.
    const area = grow(guide, 0.16, size);
    const scale = Math.min(1, 1400 / area.h);
    const crop = canvas(Math.round(area.w * scale), Math.round(area.h * scale));
    const box = {
      x: (guide.x - area.x) * scale,
      y: (guide.y - area.y) * scale,
      w: guide.w * scale,
      h: guide.h * scale,
    };
    try {
      context(crop).drawImage(src, area.x, area.y, area.w, area.h, 0, 0, crop.width, crop.height);
      const result = await lookup(crop, box);
      const match = result && rankVisual(cat, result);
      if (match) return match;
      // OCR depends on a first-use WASM download. Avoid building the text
      // index or retaining a full-size cell if it never arrives.
      const miss: ScanResult = { conf: "none", alts: [], hint: "" };
      if (isClosed()) return miss;
      const ocr = getWorker().catch(() => null);
      if (!(await within(ocr, 3500)) || isClosed()) return miss;
      const cell = cardFrom(crop, { w: crop.width, h: crop.height }, box);
      const candidates = result?.hits.map((hit) => hit.pid) ?? [];
      const text = readPocket(indexFor(cat, cards), cell, candidates).finally(() => release(cell));
      const fallback = await within(text, 5000);
      if (!fallback) return miss;
      return fallback.conf === "high" ? { ...fallback, conf: "medium" } : fallback;
    } finally {
      release(crop);
    }
  }
  return {
    ready,
    read,
    close() {
      closed = true;
      stop();
    },
  };
}
