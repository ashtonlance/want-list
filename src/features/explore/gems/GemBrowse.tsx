import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useMemo, useState } from "react";
import { useOverlayNav } from "~/app/overlayNav";
import { Empty } from "~/components/ui/empty";
import { useAuth } from "~/features/auth/AuthProvider";
import { useCards } from "~/features/cards/api";
import { useAddCards } from "~/features/cards/create";
import { isGot } from "~/features/cards/pricing";
import { formatDate } from "~/lib/format";
import { useScrollRestoration } from "~/lib/scroll";
import { usePhotoFeed } from "~/ui/Lightbox";
import { Rail, RailItem } from "~/ui/Rail";
import { PokemonSearch } from "~/ui/PokemonSearch";
import { Select } from "~/ui/Select";
import { useInSideBar } from "~/ui/sideSlot";
import { useStuck } from "~/ui/useStuck";
import { VirtualGrid } from "~/ui/VirtualGrid";
import { AddedMark, ExCard, QuickWant } from "../ExCard";
import { LanguageSwitch } from "../LanguageSwitch";
import { catalogLightbox, listMark } from "../display";
import { listLookup } from "../onList";
import { useQuickAddTo } from "../quickAdd";
import { patchLiveUi } from "../state";
import { finishes, gemRows, type GemCard } from "./catalog";
import { gemPrice, gemIdentity, useGemPrices } from "./prices";
import { packs, volume } from "./packs";

const options = [{ value: "", label: "All finishes" }, ...finishes.map((value) => ({ value, label: value }))];

export default function GemBrowse({ code }: { code: string }) {
  const { data: guide } = useGemPrices();
  const desktop = useInSideBar();
  const tools = useStuck();
  const navigate = useNavigate({ from: "/explore/" });
  const { q = "", finish: requested = "" } = useSearch({ from: "/explore/" });
  const finish = finishes.includes(requested) ? requested : "";
  const pack = packs.find((p) => p.code === code);
  const rows = useMemo(() => gemRows(code, q, finish), [code, q, finish]);
  const available = useMemo(() => {
    const names = [...new Set(gemRows(code, "", finish).map((card) => card.name.toLowerCase()))];
    return (name: string) => names.some((card) => card.includes(name.toLowerCase()));
  }, [code, finish]);
  const previews = rows.filter((row) => row.gem.preview).length;
  const key = JSON.stringify([code, q, finish]);
  const [typed, setTyped] = useState(q);
  const [seen, setSeen] = useState(q);
  if (seen !== q) {
    setSeen(q);
    setTyped(q);
  }
  const update = (gems: string, query: string, style: string) => {
    void navigate({
      search: { gems, q: query || undefined, finish: style || undefined },
      replace: gems === code,
      resetScroll: false,
    });
    window.scrollTo({ top: 0 });
  };
  const language = (
    <LanguageSwitch
      value="gems"
      onGems={() => update("all", "", "")}
      onChange={(lang) => {
        patchLiveUi({ lang });
        void navigate({ search: { lang } });
        window.scrollTo({ top: 0 });
      }}
    />
  );
  return (
    <>
      <div className="ex-tools" ref={tools}>
        <div className="ex-bar">
          <PokemonSearch
            wrapClassName="flex-1"
            aria-label="Search Gem Packs"
            placeholder={desktop ? "Name or #" : "Search"}
            value={typed}
            available={available}
            onValueChange={(value) => {
              setTyped(value);
              update(code, value, finish);
            }}
          />
          <Select
            aria-label="Gem Pack finish"
            className="w-36"
            options={options}
            value={finish}
            onChange={(value) => update(code, q, value)}
          />
        </div>
        {!desktop ? language : null}
        <Rail
          label="Volumes"
          sideBefore={
            <section className="px-3 pb-2">
              <h2 className="side-head px-0">Language</h2>
              {language}
            </section>
          }
        >
          <RailItem label="All volumes" pressed={!pack} onPick={() => update("all", q, finish)} />
          {packs.map((p) => (
            <RailItem
              key={p.code}
              label={`Vol. ${volume(p.code)}`}
              sub={p.preview ? "Preview" : desktop ? p.code : undefined}
              pressed={p.code === code}
              onPick={() => update(p.code, q, finish)}
            />
          ))}
        </Rail>
      </div>
      <section className="ex-set-head">
        <div>
          <h2 className={!pack ? "max-lg:sr-only" : undefined}>
            {pack ? `Gem Pack Vol. ${volume(code)} · ${code}` : "Chinese Gem Packs"}
          </h2>
          <p className="ex-meta max-lg:text-xs" aria-live="polite">
            Simplified Chinese
            {!pack?.preview ? ` · ${(rows.length - previews).toLocaleString()} released` : null}
            {previews || pack?.preview ? ` · ${previews} preview${previews === 1 ? "" : "s"}` : null}
          </p>
        </div>
        {pack ? (
          <a
            className="ex-meta underline underline-offset-2"
            target="_blank"
            rel="noopener noreferrer"
            href={`https://www.pokemon.cn/tcg/product/${pack.notice}.html`}
          >
            {pack.preview ? "Announced for " : ""}
            {formatDate(pack.date)}
          </a>
        ) : null}
        {rows.length > previews ? (
          <p className="ex-meta w-full max-lg:text-xs">
            Cardmarket · 30-day average{guide ? " · " + formatDate(guide.asOf.slice(0, 10)) : ""}
            {guide?.fx ? (
              <>
                <br />
                USD estimates · {guide.fx.fallback ? "Saved ECB rate" : "ECB rate"} ·{" "}
                {formatDate(guide.fx.date)}
              </>
            ) : guide ? (
              " · EUR"
            ) : null}
          </p>
        ) : null}
      </section>
      <GemGrid guide={guide} key={key} rows={rows} scrollKey={`live:gems:${key}`} />
      <p className="hint">
        Checklists and images from TCGGuy and PikaPanda. Vol. 8 includes revealed cards only. Finish names
        describe the visible patterns.
      </p>
    </>
  );
}

function GemGrid({
  rows,
  scrollKey,
  guide,
}: {
  rows: GemCard[];
  scrollKey: string;
  guide: ReturnType<typeof useGemPrices>["data"];
}) {
  useScrollRestoration(scrollKey, true);
  const { cards } = useCards();
  const onList = useMemo(() => listLookup(cards), [cards]);
  const { canWrite } = useAuth();
  const addTo = useQuickAddTo();
  const { fromLive } = useAddCards();
  const { open } = useOverlayNav();
  const toPhoto = useCallback(
    (d: GemCard) => {
      const want = canWrite ? { coll: addTo, run: () => fromLive(d, "want", addTo) } : null;
      const item = catalogLightbox(d, d.img, listMark(onList(d)), want);
      return {
        ...item,
        caption: [item.caption, d.gem.finish, d.gem.preview ? "Preview" : ""].filter(Boolean).join(" · "),
        referrerPolicy: "no-referrer" as const,
        onDetails: () => open({ live: d.id }),
      };
    },
    [canWrite, addTo, fromLive, onList, open],
  );
  const photoOf = usePhotoFeed(rows, toPhoto);
  const tile = useCallback(
    (d: GemCard, at: number) => {
      const have = onList(d);
      const average = guide?.items[gemIdentity(d)?.key ?? ""]?.average;
      return (
        <ExCard
          key={d.id}
          sr={d.id}
          label={`${d.name}, ${d.set}, ${d.number}, ${d.gem.finish}`}
          name={d.name}
          img={d.img}
          privateImageRequest
          set={d.setId}
          number={d.number}
          language="CN"
          badge={d.gem.preview ? "Preview" : undefined}
          printing={`${d.rarity} · ${d.gem.finish}`}
          onOpen={() => open({ live: d.id }, d.id)}
          onPhoto={photoOf(at)}
          line={
            <>
              {average ? (
                <span
                  className="ex-price"
                  title={
                    guide.fx ? "Cardmarket 30-day average converted to USD" : "Cardmarket 30-day average"
                  }
                >
                  {gemPrice(average, guide.fx)}
                </span>
              ) : null}
              <span lang="zh-Hans" className="ex-meta truncate">
                {d.gem.chinese}
              </span>
              {have ? (
                <AddedMark have={isGot(have)} />
              ) : canWrite ? (
                <QuickWant name={d.name} coll={addTo} onWant={() => fromLive(d, "want", addTo)} />
              ) : null}
            </>
          }
        />
      );
    },
    [onList, open, photoOf, canWrite, addTo, fromLive, guide],
  );
  return rows.length ? (
    <VirtualGrid className="ex-grid" items={rows} renderItem={tile} scrollKey={scrollKey} />
  ) : (
    <Empty>No cards match. Try another volume or finish.</Empty>
  );
}
