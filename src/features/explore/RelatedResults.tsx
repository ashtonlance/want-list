import { useMemo } from "react";
import { useOverlayNav } from "~/app/overlayNav";
import { useCatalog } from "../catalog/catalog";
import { matchCatalog } from "../catalog/match";
import { pidOf } from "../cards/pricing";
import { CardImage } from "~/ui/CardImage";
import { useArtIndex } from "./recs/useArtIndex";
import { useQuery } from "@tanstack/react-query";
import { runJob, snapshot } from "./recs/background";
import { exact } from "./recs/similar";
import { printings } from "./recs/illustrations";
import { gems } from "./gems/catalog";
import { gemIdentity } from "./gems/prices";
import type { Seed } from "./Related";
import type { LiveCard } from "./tcgdex";
export default function RelatedResults({ seed, menuClose }: { seed: Seed; menuClose?: () => void }) {
  const { data: cat, isError } = useCatalog();
  const index = useArtIndex();
  const { open } = useOverlayNav();
  const info = useMemo(() => {
    if (!cat) return null;
    let id = seed.id;
    if ("status" in seed) {
      if ("collections" in seed) {
        if (seed.lang === "CN") {
          const key = gemIdentity(seed)?.key;
          id = gems.find((g) => key && gemIdentity(g)?.key === key)?.id ?? "";
        } else {
          const match = pidOf(seed) ? { pid: pidOf(seed) } : matchCatalog(cat, seed);
          id = "pid" in match && match.pid ? "cat:" + String(match.pid) : "";
        }
      } else if (seed.gemCard) id = seed.gemCard.id;
      else if (seed.tcgProduct) id = "cat:" + String(seed.tcgProduct);
    } else if (seed.pid) id = "cat:" + String(seed.pid);
    const source = exact(cat, id) ?? {
      id,
      name: seed.name,
      illustrator: "illustrator" in seed ? seed.illustrator : "",
    };
    return {
      alternates: printings(id)
        .filter((k) => k !== id)
        .flatMap((k) => exact(cat, k) ?? []),
      seed: { id: source.id, name: source.name, illustrator: source.illustrator },
    };
  }, [cat, seed]);
  const neighbors = useQuery({
    queryKey: ["related", snapshot(cat), snapshot(index), info?.seed],
    enabled: !!info && !!cat && index !== undefined,
    staleTime: Infinity,
    queryFn: async ({ signal }) => {
      if (!cat || !info) throw new Error("Missing card");
      const answer = await runJob(cat, index ?? null, { kind: "related", seed: info.seed }, signal);
      if (answer.kind !== "related") throw new Error("Unexpected results");
      return answer.results;
    },
  });
  const data = info && neighbors.data ? { alternates: info.alternates, matches: neighbors.data } : null;
  if (!data)
    return <p className="hint">{isError || neighbors.isError ? "Catalog unavailable" : "Finding cards…"}</p>;
  const tile = (d: LiveCard, why: string) => (
    <button
      type="button"
      key={d.id}
      className="min-w-0 rounded-md bg-transparent text-left text-xs"
      onClick={() => {
        menuClose?.();
        open({ live: d.id }, undefined, true);
      }}
    >
      <span className="relative block aspect-[5/7] overflow-hidden rounded-md">
        <CardImage src={d.img} name={d.name} referrerPolicy="no-referrer" />
      </span>
      <b className="mt-1 block truncate">{d.name}</b>
      <span className="block">
        {d.gem ? "CN" : d.jp ? "JP" : "EN"} #{d.number}
      </span>
      <span className="block truncate">{d.set}</span>
      <span className="text-muted-foreground">{why}</span>
    </button>
  );
  const art = data.matches.filter((m) => m.why === "Similar art");
  const other = data.matches.filter((m) => m.why !== "Similar art");
  return (
    <>
      {data.alternates.length ? (
        <>
          <h4 className="mt-3 mb-2 text-sm font-semibold">Compare printings</h4>
          <div className="grid grid-cols-2 gap-3">
            {data.alternates.map((d) => tile(d, d.gem?.finish ?? d.rarity))}
          </div>
        </>
      ) : null}
      {art.length ? (
        <>
          <h4 className="mt-3 mb-2 text-sm font-semibold">Similar art</h4>
          <div className="grid grid-cols-2 gap-3">
            {art.map((m) => tile(m.card, m.card.gem?.finish ?? m.card.rarity))}
          </div>
        </>
      ) : null}
      {other.length ? (
        <>
          <h4 className="mt-3 mb-2 text-sm font-semibold">By artist or name</h4>
          <div className="grid grid-cols-2 gap-3">{other.map((m) => tile(m.card, m.why))}</div>
        </>
      ) : null}
      {!data.matches.length ? <p className="hint">No close matches yet.</p> : null}
    </>
  );
}
