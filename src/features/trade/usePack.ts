import { useEffect, useState, useRef, useMemo } from "react";
import { faceKey, prepare, readPack } from "./pack";
import { type TradeCard } from "./shortlist";

export function usePack(pinned: readonly TradeCard[]) {
  const [version, refresh] = useState(0);
  const [loaded, show] = useState<{ pins: readonly TradeCard[]; faces: Map<string, string> } | null>(null);
  const faces = useMemo(
    () => (loaded?.pins === pinned ? loaded.faces : new Map<string, string>()),
    [pinned, loaded],
  );
  const [progress, report] = useState<number | null>(null);
  const [error, fail] = useState(false);
  const job = useRef<AbortController | null>(null);
  const keys = useMemo(() => pinned.map(faceKey), [pinned]);
  useEffect(() => {
    const urls = new Map<string, string>();
    let stale = false;
    if (pinned.length && typeof indexedDB !== "undefined")
      void readPack(pinned)
        .then((pack) => {
          if (stale) return;
          for (const [id, face] of pack)
            urls.set(id, URL.createObjectURL(new Blob([face.bytes], { type: face.type })));
          show({ pins: pinned, faces: urls });
        })
        .catch(() => {
          if (!stale) fail(true);
        });
    return () => {
      stale = true;
      for (const url of urls.values()) URL.revokeObjectURL(url);
    };
  }, [pinned, version]);
  useEffect(
    () => () => {
      job.current?.abort();
    },
    [pinned],
  );
  async function start() {
    if (job.current) return;
    const controller = new AbortController();
    job.current = controller;
    report(0);
    fail(false);
    try {
      await prepare(pinned, controller.signal, report);
      if (!controller.signal.aborted) refresh((n) => n + 1);
    } catch {
      fail(true);
    } finally {
      job.current = null;
      report(null);
    }
  }
  return {
    faces,
    error,
    ready: keys.filter((key) => faces.has(key)).length,
    progress,
    start,
    cancel: () => job.current?.abort(),
  };
}
