import { useCards } from "../cards/api";
import { findOnList } from "../cards/create";
import { listMark } from "./display";
import { useGemPrices, gemPrice } from "./gems/prices";
import { formatDate, formatMoney } from "~/lib/format";
import { remember, restore, forget } from "./hunt";
import { useMemo, useRef, useLayoutEffect } from "react";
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
  const { cards } = useCards();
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
      current: exact(cat, id),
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
  const guide = useGemPrices(!!info && (info.alternates.some((x) => !!x.gem) || !!info.current?.gem)).data;
  const results = useRef<HTMLDivElement>(null);
  const ready = !!data;
  useLayoutEffect(() => {
    if (!ready) return;
    const anchor = restore(seed.id);
    if (!anchor) return;
    const frame = requestAnimationFrame(() => {
      const tile = Array.from(
        results.current?.querySelectorAll<HTMLButtonElement>("button[data-print]") ?? [],
      ).find((x) => x.dataset.print === anchor.result);
      const sheet = tile?.closest(".sheet-card,.pane");
      if (sheet && tile) {
        // Keep saved comparison offsets relative to the sheet, including older bookmarks.
        const scroller = tile.closest(".detail-scroll") ?? sheet;
        scroller.scrollTop +=
          tile.getBoundingClientRect().top - sheet.getBoundingClientRect().top - anchor.offset;
        tile.focus({ preventScroll: true });
      }
      forget(seed.id);
    });
    return () => cancelAnimationFrame(frame);
  }, [seed.id, ready]);
  if (!data || !info)
    return <p className="hint">{isError || neighbors.isError ? "Catalog unavailable" : "Finding cards…"}</p>;
  const tile = (d: LiveCard, why: string, comparison = false) => {
    const match = comparison ? listMark(findOnList(cards, d)) : null;
    const quote = d.gem ? guide?.items[gemIdentity(d)?.key ?? ""] : undefined;
    const price = d.gem
      ? quote?.average && guide
        ? gemPrice(quote.average, guide.fx) +
          " · Cardmarket 30d " +
          formatDate(guide.asOf.slice(0, 10)) +
          (guide.fx ? " · ECB " + formatDate(guide.fx.date) : "")
        : null
      : d.market
        ? formatMoney(d.market) + " · TCGplayer" + (d.upd ? " " + formatDate(d.upd) : "")
        : null;
    return (
      <button
        type="button"
        key={d.id}
        className="min-w-0 rounded-md border-0 bg-transparent p-0 text-left text-xs aria-current:ring-1 aria-current:ring-input"
        data-print={d.id}
        aria-current={d.id === info.seed.id ? true : undefined}
        onClick={(event) => {
          if (d.id === info.seed.id) return;
          const el = event.currentTarget;
          if (!menuClose)
            remember(
              info.seed.id,
              info.seed.name,
              seed.id,
              d.id,
              el.getBoundingClientRect().top -
                (el.closest(".sheet-card,.pane")?.getBoundingClientRect().top ?? 0),
            );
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
        <span className="block">{d.set}</span>
        <span className="text-muted-foreground">{why === "None" ? "" : why}</span>
        {comparison ? (
          <>
            <b className="block">
              {d.id === info.seed.id ? "Current · " : ""}
              {match ?? "Not on list"}
            </b>
            <span className="block">{price ?? "Unpriced"}</span>
          </>
        ) : null}
      </button>
    );
  };
  const art = data.matches.filter((m) => m.why === "Similar art");
  const other = data.matches.filter((m) => m.why !== "Similar art");
  return (
    <div ref={results}>
      {info.current ? (
        <div className="flex items-center gap-2 py-2 text-sm">
          <span className="relative w-9 aspect-[5/7]">
            <CardImage src={info.current.img} name={info.current.name} />
          </span>
          From {info.current.name} · #{info.current.number}
        </div>
      ) : null}
      {data.alternates.length ? (
        <>
          <h4 className="mt-3 mb-2 text-sm font-semibold">Compare printings</h4>
          <div className="grid grid-cols-2 gap-3">
            {[...(info.current ? [info.current] : []), ...data.alternates].map((d) =>
              tile(d, d.gem?.finish ?? d.rarity, true),
            )}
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
    </div>
  );
}
