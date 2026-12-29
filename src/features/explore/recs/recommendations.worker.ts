import { parseCatalog, type Catalog } from "../../catalog/catalog";
import { compute, type Request } from "./compute";
import type { ArtIndex } from "./art";

// Keep the catalog, art and their WeakMap indexes in this worker across
// tabs. Never read storage, fetch collection data, or make account writes.
let catalog: Catalog | undefined;
let art: ArtIndex | null = null;
self.onmessage = ({ data }: MessageEvent<Request>) => {
  if (data.catalog)
    catalog = typeof data.catalog === "string" ? parseCatalog(JSON.parse(data.catalog)) : data.catalog;
  if (data.art !== undefined) art = data.art;
  if (!catalog) throw new Error("Missing catalog");
  self.postMessage({ id: data.id, answer: compute(catalog, art, data.job) });
};
