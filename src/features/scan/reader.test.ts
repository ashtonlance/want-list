import { afterEach, expect, it, vi } from "vitest";
import type { Catalog } from "~/features/catalog/catalog";
import { getWorker } from "./engine/ocr";
import { createReader } from "./reader";

vi.mock("./engine/ocr", () => ({
  getWorker: vi.fn(() => Promise.reject(new Error("offline"))),
}));

vi.mock("./engine/image", () => ({
  canvas: (width: number, height: number) => ({ width, height }),
  context: () => ({
    drawImage: vi.fn(),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
  }),
  release: vi.fn(),
}));

class CameraWorker {
  onmessage?: (event: { data: unknown }) => void;
  postMessage = vi.fn((data: unknown) => {
    if (typeof data !== "string") this.onmessage?.({ data: { empty: true, hits: [] } });
  });
  terminate = vi.fn();
}

function open() {
  const worker = new CameraWorker();
  vi.stubGlobal("Worker", function MockWorker() {
    return worker;
  });
  const cat: Catalog = {
    cards: [],
    byPid: new Map(),
    sets: [],
    rarities: [],
    artists: [],
    asOf: "",
    upcoming: [],
  };
  const reader = createReader(cat);
  const shot = () =>
    reader.read(document.createElement("canvas"), { w: 400, h: 600 }, { x: 20, y: 40, w: 360, h: 500 });
  return { worker, reader, shot };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("drops a pending shot when leaving the camera without running OCR", async () => {
  const { worker, reader, shot } = open();
  const result = shot();
  reader.close();
  expect((await result).conf).toBe("none");
  expect(worker.terminate).toHaveBeenCalledOnce();
  expect(getWorker).not.toHaveBeenCalled();
});

it("lets a slow visual download finish in time for the next shot", async () => {
  vi.useFakeTimers();
  const { worker, reader, shot } = open();
  const first = shot();
  await vi.advanceTimersByTimeAsync(4001);
  expect((await first).conf).toBe("none");
  worker.onmessage?.({ data: "ready" });
  expect((await shot()).conf).toBe("empty");
  expect(getWorker).toHaveBeenCalledOnce();
  expect(worker.postMessage).toHaveBeenCalledTimes(2);
  reader.close();
});

it("keeps manual search available when both readers fail", async () => {
  const { worker, reader, shot } = open();
  worker.onmessage?.({ data: "failed" });
  expect((await shot()).alts).toEqual([]);
  expect(worker.terminate).toHaveBeenCalledOnce();
  expect(getWorker).toHaveBeenCalledOnce();
  reader.close();
});
