import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { queryKeys } from "~/data/keys";

import { parseArt, type ArtIndex } from "./art";

/** art.bin, or null when it isn't there yet (before the first fingerprint run) or can't be read. */
async function fetchArt(): Promise<ArtIndex | null> {
  const r = await fetch(import.meta.env.BASE_URL + "art.bin");
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`art.bin: HTTP ${r.status}`);
  const index = parseArt(await r.arrayBuffer());
  if (import.meta.env.DEV) console.debug(`art.bin: ${String(index.pids.length)} cards`);
  return index;
}

// Only mounted by For You and Find similar. Allow slow or missing art
// to fall back to metadata without running two full scans on a warm start.
export function useArtIndex() {
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setExpired(true), 1200);
    return () => window.clearTimeout(timer);
  }, []);
  const q = useQuery({
    queryKey: queryKeys.art,
    queryFn: fetchArt,

    // Read once per app start; the service worker fetches the day's new file for the next start.
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
  });
  return q.isPending && !expired ? undefined : (q.data ?? null);
}
