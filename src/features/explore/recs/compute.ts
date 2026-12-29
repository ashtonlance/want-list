import type { Catalog } from "../../catalog/catalog";
import type { UpcomingRow } from "../../upcoming/model";
import type { LiveCard } from "../tcgdex";
import { refillPicks, offThemePicks, type RefillInput, type RefillDepth } from "../refill";
import type { ArtIndex } from "./art";
import { dailyPicks } from "./daily";
import { related } from "./similar";

interface Feed {
  input: Omit<RefillInput, "catalog" | "art"> & RefillDepth;
  previews: readonly UpcomingRow[];
  order: readonly string[];
}
export type Neighbors = Pick<LiveCard, "name" | "illustrator" | "id">;
export type Job = { kind: "feed"; feed: Feed } | { kind: "related"; seed: Neighbors };
export function compute(catalog: Catalog, art: ArtIndex | null, job: Job) {
  if (job.kind === "related") return { kind: job.kind, results: related(catalog, art, job.seed) };
  const { input, previews, order } = job.feed;
  const args = { ...input, catalog, art };
  const refill = refillPicks(args);
  const { hidden } = offThemePicks(args);
  return {
    kind: job.kind,
    results: dailyPicks(
      { ...args, picks: args.picks.filter((p) => !hidden.has(p.id)) },
      refill,
      previews,
      order,
      input.depth ?? new Map(),
    ),
  };
}
export type Answer = ReturnType<typeof compute>;
export interface Request {
  id: number;
  catalog?: Catalog | string;
  art?: ArtIndex | null;
  job: Job;
}
