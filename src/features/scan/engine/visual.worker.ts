import type { Frame } from "./outline";
import { parseFaces, searchFaces } from "./visual";

let faces: ReturnType<typeof parseFaces> | undefined;

// The only fetch is the static catalog asset. Pixels never leave the worker or enter a cache.
self.onmessage = async ({ data }: MessageEvent<string | Frame>) => {
  try {
    if (typeof data === "string") {
      const response = await fetch(data);
      if (!response.ok) throw new Error("Missing scanner index");
      faces = parseFaces(await response.arrayBuffer());
      self.postMessage("ready");
    } else if (faces) {
      self.postMessage(searchFaces(faces, data));
    }
  } catch {
    self.postMessage("failed");
  }
};
