import { printingMatches } from "~/features/cards/printingMatches";
import { TodaySheet } from "./TodaySheet";
import { ResumeComparison } from "./ResumeComparison";
import { chineseFocus, mixedPage, newArtFirst, printingFocus } from "./recs/mix";
import { titleIntent } from "./recs/title";
import { distinct, printKey } from "./recs/identity";
import { printings } from "./recs/illustrations";
import { gemIdentity, gemPrice, useGemPrices } from "./gems/prices";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Fragment, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useOverlayNav } from "~/app/overlayNav";
import { Empty } from "~/components/ui/empty";
import { Toggle } from "~/components/ui/toggle";
import { Rail, RailItem, RailAction } from "~/ui/Rail";
import { useInSideBar } from "~/ui/sideSlot";
import { useAuth } from "~/features/auth/AuthProvider";
import { useCards } from "~/features/cards/api";
import { useAddCards } from "~/features/cards/create";
import type { Card } from "~/features/cards/types";

import { formatDate, formatMoney } from "~/lib/format";
import { glide, useEnterAnimation } from "~/lib/motion";
import { useScrollRestoration } from "~/lib/scroll";
import {
  ActiveFilters,
  Choices,
  FilterButton,
  FilterSection,
  FilterSheet,
  type ActiveFilter,
} from "~/ui/Filters";
import { Select } from "~/ui/Select";
import { useFilterSheet } from "~/ui/useFilterSheet";
import { useStuck } from "~/ui/useStuck";
import { SkeletonGrid } from "~/ui/Skeleton";
import { AddedMark, ExCard, PassButton, PriceTag, QuickWant } from "./ExCard";
import { PokemonSearch } from "~/ui/PokemonSearch";
import { useLiveCards } from "./live";
import { useCatalog } from "~/features/catalog/catalog";
import { sanitizedDates } from "~/features/catalog/feed";
import { mergeNames, sameName, tidyRarity } from "~/features/catalog/names";
import { fullArtCards, isFullArt } from "~/features/catalog/rarity";
import { VirtualGrid } from "~/ui/VirtualGrid";
import { usePhotoFeed } from "~/ui/Lightbox";
import { catalogLightbox, GOT } from "./display";
import {
  isPickAdded,
  pickImage,
  pickMark,
  pickOnList,
  reasonWithoutRarity,
  WILDCARDS,
  withLive,
  type PickCard,
} from "./picks";
import { ALL_PICKS } from "./search";
import { compareCollectionNames } from "~/features/cards/collections";
import {
  CAP_OPTIONS,
  DEFAULT_PICKS_UI,
  ERA_OPTIONS,
  inEra,
  patchPicksUi,
  usePicksUi,
  type PicksSort,
} from "./state";
import { usePickStatus } from "./usePickStatus";
import { usePicks } from "./usePicks";
import { depthOf, depthStore, depthToday, showDeeper } from "./recs/depth";
import { rememberShown } from "./recs/shown";
import { DAILY_OPEN } from "./recs/mix";
import { useStore } from "~/lib/store";

const SORTS: readonly { value: PicksSort; label: string }[] = [
  { value: "rec", label: "Best match" },
  { value: "new", label: "Newest sets first" },
  { value: "old", label: "Oldest sets first" },
  { value: "low", label: "Price: low to high" },
  { value: "high", label: "Price: high to low" },
  { value: "name", label: "Name: A to Z" },
];

const LOOKS = [
  { value: "any", label: "Any look" },
  { value: "full", label: "Full art only" },
] as const;

/** Scrolling to the end of a tab shows this many more picks for its collection, or for each in "All picks"... */
const PAGE = 8;
const ALL_PAGE = 4;
/** ...up to this many open picks per collection. */
const MAX_DEPTH = 240;

interface CollTab {
  name: string;
  /** Picks still waiting for an answer. */
  open: number;
}

/** The collection a quick Want adds a pick to: its own, or none for a wildcard. */
const quickCollOf = (p: PickCard) => (p.coll === WILDCARDS ? "" : p.coll);
const isOpen = (cards: readonly Card[], p: PickCard) => p.status === "new" && !pickOnList(cards, p);

/** One tab per collection with picks: Wildcards first, then collection names A–Z. */
function collTabs(picks: readonly PickCard[], cards: readonly Card[]): CollTab[] {
  const m = new Map<string, CollTab>();
  for (const p of picks) {
    const t = m.get(p.coll) ?? { name: p.coll, open: 0 };
    if (isOpen(cards, p)) t.open++;
    m.set(p.coll, t);
  }
  return [...m.values()].sort(
    (a, b) =>
      Number(b.name === WILDCARDS) - Number(a.name === WILDCARDS) || compareCollectionNames(a.name, b.name),
  );
}

const pickKey = printKey;

/** One choice per rarity, however a pick spells it, most picks first, for the rarity filter. */
function rarityOptions(picks: readonly PickCard[], chosen: string): { value: string; label: string }[] {
  const counts = new Map<string, number>();
  for (const p of picks) if (p.rarity) counts.set(p.rarity, (counts.get(p.rarity) ?? 0) + 1);
  if (chosen && !counts.has(chosen)) counts.set(chosen, 0);
  const spellings = [...counts.keys()];
  const uses = [...counts.values()];
  const { names, index } = mergeNames(spellings, uses, tidyRarity);
  const total = names.map(() => 0);
  index.forEach((g, i) => (total[g] = (total[g] ?? 0) + (uses[i] ?? 0)));
  const order = names
    .map((name, g) => ({ name, n: total[g] ?? 0 }))
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  return [{ value: "", label: "Any rarity" }, ...order.map((e) => ({ value: e.name, label: e.name }))];
}

/** Explore's picks: cards Claude suggested for each collection. */
export function PicksView() {
  const { coll, artist = "" } = useSearch({ from: "/explore/picks" });
  const navigate = useNavigate({ from: "/explore/picks" });
  const { picks, loaded, refilled, day } = usePicks();
  // The side bar has less room for each collection's count than a chip.
  const side = useInSideBar();
  const tools = useStuck();
  const { cards } = useCards();
  const guide = useGemPrices().data;
  const ui = usePicksUi();
  const { canWrite } = useAuth();
  const { fromPick } = useAddCards();
  const { open } = useOverlayNav();
  const catalog = useCatalog();
  const setDates = useMemo(() => {
    const cat = catalog.data;
    if (!cat) return new Map<string, string>();
    const dates = sanitizedDates(cat);
    const m = new Map<string, string>();
    cat.sets.forEach((s, i) => {
      const k = s.name.toLowerCase();
      if (!m.get(k)) m.set(k, dates[i] ?? "");
    });
    return m;
  }, [catalog.data]);
  const passOn = usePickStatus();
  const sheet = useFilterSheet();
  const changes = useFilterSheet();

  const tabs = useMemo(() => collTabs(picks, cards), [picks, cards]);
  const tab = !tabs.length
    ? undefined
    : coll === ALL_PICKS || tabs.some((t) => t.name === coll)
      ? (coll ?? ALL_PICKS)
      : ALL_PICKS;
  const isAll = tab === ALL_PICKS;

  // Keep the daily mix. Filtering comes before collapsing printings.
  const base = useMemo(() => {
    const sorted = picks.filter((p) => isAll || p.coll === tab);
    if (!isAll) return sorted;
    const seen = new Set<string>();
    return sorted.filter((p) => {
      const k = pickKey(p);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [picks, tab, isAll]);

  // Live prices and artists only for picks that can show, not every pick ever made.
  const liveIds = useMemo(
    () => [
      ...new Set(
        base
          .filter((p) => (ui.showPassed || p.status !== "passed") && !(ui.hideAdded && isPickAdded(cards, p)))
          .flatMap((p) => (p.tcgdexId ? [p.tcgdexId] : [])),
      ),
    ],
    [base, cards, ui.showPassed, ui.hideAdded],
  );
  const live = useLiveCards(liveIds);
  const all = useMemo(
    () => base.map((p) => withLive(p, p.tcgdexId ? live.map.get(p.tcgdexId) : undefined)),
    [base, live.map],
  );

  const q = useDeferredValue(ui.q.trim().toLowerCase());
  const shown = useMemo(() => {
    const dateOf = (p: PickCard) => p.release ?? setDates.get(p.set.toLowerCase()) ?? "";
    const cat = catalog.data;
    const art = ui.fullArt && cat ? fullArtCards(cat) : null;
    const isArt = (p: PickCard) => {
      if (p.gemCard) return p.gemCard.gem.finish === "Full art";
      const c = p.tcgProduct != null ? cat?.byPid.get(p.tcgProduct) : undefined;
      return c && art ? art.has(c) : isFullArt(p.rarity, p.number, { name: p.name });
    };
    const out = all.filter(
      (p) =>
        (ui.showPassed || p.status !== "passed") &&
        !(ui.hideAdded && isPickAdded(cards, p)) &&
        (ui.language === "any" || p.lang === ui.language) &&
        (!ui.cap || (p.market != null && p.market > 0 && !!p.priceAsOf && p.market <= ui.cap)) &&
        (!ui.rarity || sameName(p.rarity, ui.rarity)) &&
        (!ui.fullArt || isArt(p)) &&
        inEra(ui.era === "any" ? "" : dateOf(p), ui.era) &&
        (!artist || sameName(p.illustrator, artist)) &&
        (!q ||
          [
            p.name,
            p.set,
            p.number,
            p.illustrator,
            p.rarity,
            p.coll,
            p.lang,
            p.gemCard?.gem.finish,
            p.gemCard?.gem.chinese,
          ]
            .join(" ")
            .toLowerCase()
            .includes(q)),
    );
    if (ui.sort === "low") out.sort((a, b) => (a.market ?? Infinity) - (b.market ?? Infinity));
    if (ui.sort === "high") out.sort((a, b) => (b.market ?? -1) - (a.market ?? -1));
    if (ui.sort === "new") out.sort((a, b) => dateOf(b).localeCompare(dateOf(a)));
    if (ui.sort === "old") out.sort((a, b) => (dateOf(a) || "9").localeCompare(dateOf(b) || "9"));
    if (ui.sort === "name") out.sort((a, b) => a.name.localeCompare(b.name));
    if (
      ui.language !== "any" ||
      ui.sort !== "rec" ||
      q ||
      ui.showPassed ||
      artist ||
      ui.rarity ||
      !ui.hideAdded
    )
      return distinct(out);
    const focused =
      (!isAll && !!tab && !!cat && titleIntent(tab, cat).lang === "CN") ||
      chineseFocus(isAll ? cards : cards.filter((c) => tab && c.collections.includes(tab)));
    const collectingPrints = !isAll && tab && cat && printingFocus(tab, cat);
    return mixedPage(distinct(collectingPrints ? out : newArtFirst(out, cards, cat)), focused);
  }, [
    ui.language,
    tab,
    isAll,
    all,
    cards,
    setDates,
    catalog.data,
    ui.showPassed,
    ui.hideAdded,
    ui.cap,
    ui.rarity,
    ui.fullArt,
    ui.era,
    ui.sort,
    artist,
    q,
  ]);

  // Keep the first screen and what the collector scrolls to. Let unseen cards benefit from
  // the background art index and later feedback without jumping under the pointer.
  useEffect(() => {
    if (!refilled || !shown.length) return;
    const positions = new Map(shown.map((p, i) => [p.id, i + 1]));
    const visible = () => {
      const nodes = grid.current?.querySelectorAll<HTMLElement>(".ex-card");
      let through = 12;
      nodes?.forEach((node) => {
        if (node.getBoundingClientRect().top < window.innerHeight + 180)
          through = positions.get(node.dataset.sr ?? "") ?? through;
      });
      rememberShown(shown.slice(0, Math.max(12, through)), day);
    };
    visible();
    let timer = 0;
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(visible, 120);
    };
    window.addEventListener("scroll", later, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", later);
    };
  }, [refilled, shown, day]);
  const toPhoto = useCallback(
    (p: PickCard) => {
      const src = pickImage(p, p.tcgdexId ? live.map.get(p.tcgdexId) : undefined);
      if (!src) return null;
      const coll = quickCollOf(p);
      const want =
        !p.revealId && canWrite && p.status !== "passed"
          ? {
              coll,
              match: printingMatches(cards, p, coll, catalog.data)[0],
              run: () => fromPick(p, "want", coll),
            }
          : null;
      return {
        ...catalogLightbox(p, src, pickMark(cards, p), want),
        onDetails: () => open(p.revealId ? { live: p.id } : { pick: p.id }),
        referrerPolicy: p.revealId ? ("no-referrer" as const) : undefined,
      };
    },
    [live.map, cards, canWrite, fromPick, open, catalog.data],
  );
  const photoOf = usePhotoFeed(shown, toPhoto);

  // A new tab or filter fades the picks in; passing on one lets the rest glide into its place.
  const grid = useRef<HTMLDivElement>(null);
  const view = [
    tab,
    artist,
    ui.sort,
    ui.language,
    ui.cap,
    ui.rarity,
    ui.fullArt,
    ui.era,
    ui.showPassed,
    ui.hideAdded,
  ].join("|");
  useEnterAnimation(grid, view);
  const pass = useCallback(
    (p: PickCard) => {
      const tile = document.querySelector(`[data-sr="${CSS.escape(p.id)}"]`);
      glide(
        () => passOn(p, "passed", true),
        () => !tile?.isConnected || tile.classList.contains("dim"),
      );
    },
    [passOn],
  );

  // The end of the tab coming into view shows more picks, while its collections still have more to give
  // (one that came up short of how many it should show has run out) and the last page showed something:
  // with filters that hide nearly everything, it stops rather than loading page after page out of sight.
  const tabDepth = depthToday(useStore(depthStore), day);
  const target = (c: string) => Math.max(DAILY_OPEN, depthOf(tabDepth, c));
  const reach = tab ? target(tab) : DAILY_OPEN;
  const searched = `${view}|${q}`;
  const [lastPage, setLastPage] = useState<{ view: string; shown: number } | null>(null);
  const stalled = lastPage?.view === searched && lastPage.shown === shown.length;
  const more =
    loaded &&
    !stalled &&
    reach < MAX_DEPTH &&
    (isAll
      ? tabs.some((t) => t.open >= target(t.name))
      : (tabs.find((t) => t.name === tab)?.open ?? 0) >= reach);
  const foot = useRef<HTMLParagraphElement>(null);
  // A fresh observer after every page, so a page that still leaves the end in view loads the next one.
  useEffect(() => {
    const el = foot.current;
    if (!el || !more || !tab) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        // A fling can outrun the scroll debounce, or continue while the worker
        // ranks the next page. Preserve this page without logging unseen art.
        if (refilled) rememberShown(shown, day, { orderOnly: true });
        setLastPage({ view: searched, shown: shown.length });
        showDeeper(tab, day, reach, isAll ? ALL_PAGE : PAGE, MAX_DEPTH);
      },
      { rootMargin: "1500px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [more, tab, day, reach, isAll, searched, shown, refilled]);

  const scrollKey = `picks:${tab ?? ""}:${artist}`;
  useScrollRestoration(scrollKey, loaded, reach);

  const renderPick = useCallback(
    (p: PickCard, index: number) => {
      const count = printings(printKey(p)).length;
      const avg = p.gemCard ? guide?.items[gemIdentity(p.gemCard)?.key ?? ""]?.average : null;
      const mark = pickMark(cards, p);
      const quickColl = quickCollOf(p);
      const match =
        canWrite && !p.revealId && p.status !== "passed" && !mark
          ? printingMatches(cards, p, quickColl, catalog.data)[0]
          : undefined;
      return (
        <Fragment key={p.id}>
          <ExCard
            sr={p.id}
            actions={p.revealId ? { preview: p.id, name: p.name } : { pick: p }}
            className={p.status === "passed" ? "dim" : undefined}
            label={`${p.name}, ${p.set}${p.market != null ? `, about ${formatMoney(p.market)}` : ""}`}
            img={pickImage(p, p.tcgdexId ? live.map.get(p.tcgdexId) : undefined)}
            name={p.name}
            set={p.set}
            number={p.number}
            language={p.lang}
            printing={p.gemCard ? p.rarity + " · " + p.gemCard.gem.finish : p.rarity}
            privateImageRequest={!!(p.gemCard ?? p.revealId)}
            badge={p.preview ? "Preview" : count > 1 ? String(count) + " prints" : undefined}
            reason={reasonWithoutRarity(p.reason, p.rarity)
              .split(" · ")
              .filter((part) => part !== p.coll && part !== "Named in " + p.coll)
              .join(" · ")}
            coll={
              !p.revealId && canWrite && !mark && p.status !== "passed"
                ? `For ${quickColl === "" ? "My list" : quickColl}`
                : isAll
                  ? p.coll
                  : undefined
            }
            onOpen={() => open(p.revealId ? { live: p.id } : { pick: p.id }, p.id)}
            onPhoto={photoOf(index)}
            match={match}
            line={
              <>
                {avg && guide ? (
                  <span className="ex-price">
                    {gemPrice(avg, guide.fx)}
                    <small className="block">30d {guide.fx ? "est." : "avg"}</small>
                  </span>
                ) : (
                  <PriceTag market={p.market} />
                )}
                {mark ? (
                  <AddedMark have={mark === GOT} />
                ) : !p.revealId && canWrite && p.status !== "passed" ? (
                  <span className="ex-acts">
                    <PassButton name={p.name} onPass={() => pass(p)} />
                    <QuickWant
                      match={match}
                      name={p.name}
                      coll={quickColl}
                      onWant={() => fromPick(p, "want", quickColl)}
                    />
                  </span>
                ) : null}
              </>
            }
          />
        </Fragment>
      );
    },
    [guide, cards, canWrite, isAll, open, photoOf, live.map, pass, fromPick, catalog.data],
  );
  if (!loaded) return <SkeletonGrid className="ex-grid" count={6} />;
  if (!tab) return <Empty>No suggestions yet. Ask Claude in chat to find cards for your collections.</Empty>;

  const showTab = (next: string) => {
    void navigate({ search: (prev) => ({ ...prev, coll: next }), replace: true });
  };
  const clearArtist = () =>
    void navigate({ search: (prev) => ({ ...prev, artist: undefined }), replace: true });

  const filtered = Boolean(
    ui.language !== "any" || q || ui.cap || ui.rarity || ui.fullArt || ui.era !== "any" || artist,
  );
  const rarityChoices = rarityOptions(all, ui.rarity);
  // A rarity saved under another spelling still selects its choice.
  const rarity = rarityChoices.find((o) => sameName(o.value, ui.rarity))?.value ?? "";
  const passed = all.filter((p) => p.status === "passed").length;
  const added = all.filter((p) => isPickAdded(cards, p)).length;
  const label = <T,>(options: readonly { value: T; label: string }[], v: T) =>
    options.find((o) => o.value === v)?.label ?? String(v);
  const onFilters: ActiveFilter[] = [
    ...(ui.language === "any"
      ? []
      : [{ key: "lang", label: ui.language, clear: () => patchPicksUi({ language: "any" }) }]),
    ...(artist ? [{ key: "artist", label: `Art by ${artist}`, clear: clearArtist }] : []),
    ...(ui.fullArt ? [{ key: "art", label: "Full art", clear: () => patchPicksUi({ fullArt: false }) }] : []),
    ...(ui.cap
      ? [{ key: "cap", label: label(CAP_OPTIONS, ui.cap), clear: () => patchPicksUi({ cap: 0 }) }]
      : []),
    ...(ui.era !== "any"
      ? [{ key: "era", label: label(ERA_OPTIONS, ui.era), clear: () => patchPicksUi({ era: "any" }) }]
      : []),
    ...(rarity ? [{ key: "rarity", label: rarity, clear: () => patchPicksUi({ rarity: "" }) }] : []),
    ...(!ui.hideAdded && added
      ? [{ key: "added", label: "Showing added", clear: () => patchPicksUi({ hideAdded: true }) }]
      : []),
    ...(ui.showPassed && passed
      ? [{ key: "passed", label: "Showing passed", clear: () => patchPicksUi({ showPassed: false }) }]
      : []),
  ];
  const clearFilters = () => {
    const { cap, rarity, era, fullArt, showPassed, hideAdded } = DEFAULT_PICKS_UI;
    patchPicksUi({ language: "any", cap, rarity, era, fullArt, showPassed, hideAdded });
    if (artist) clearArtist();
  };
  return (
    <>
      <Rail label="Collections">
        <RailItem label="Today" sub={formatDate(day)} pressed={isAll} onPick={() => showTab(ALL_PICKS)} />
        <RailAction onClick={changes.show}>What changed?</RailAction>
        {tabs.map((t) => (
          <RailItem
            key={t.name}
            label={t.name}
            sub={side ? `${t.open} open` : t.open === 1 ? "1 open pick" : `${t.open} open picks`}
            pressed={tab === t.name}
            onPick={() => showTab(t.name)}
          />
        ))}
      </Rail>
      {changes.open ? <TodaySheet day={day} close={changes.hide} /> : null}
      <div className="ex-tools" ref={tools}>
        <div className="ex-bar">
          <PokemonSearch
            wrapClassName="flex-1"
            placeholder="Search picks, sets or artists"
            aria-label="Search picks"
            value={ui.q}
            onValueChange={(q) => patchPicksUi({ q })}
          />
          <FilterButton on={onFilters.length > 0 || ui.sort !== DEFAULT_PICKS_UI.sort} onClick={sheet.show} />
        </div>
        <ActiveFilters items={onFilters} onClearAll={clearFilters} />
      </div>
      {sheet.open ? (
        <FilterSheet
          onClose={sheet.hide}
          onReset={() => {
            clearFilters();
            patchPicksUi({ sort: DEFAULT_PICKS_UI.sort });
          }}
          changed={onFilters.length > 0 || ui.sort !== DEFAULT_PICKS_UI.sort}
          showLabel={`Show ${shown.length.toLocaleString()} ${shown.length === 1 ? "pick" : "picks"}`}
        >
          <Choices
            label="Language"
            value={ui.language}
            options={
              [
                { value: "any", label: "All" },
                { value: "EN", label: "EN" },
                { value: "JP", label: "JP" },
                { value: "CN", label: "CN" },
              ] as const
            }
            onChange={(language) => patchPicksUi({ language })}
          />
          <Choices label="Sort" value={ui.sort} options={SORTS} onChange={(sort) => patchPicksUi({ sort })} />
          <Choices
            label="Card look"
            value={ui.fullArt ? "full" : "any"}
            options={LOOKS}
            onChange={(v) => patchPicksUi({ fullArt: v === "full" })}
          />
          <Choices
            label="Price · TCGplayer USD"
            value={ui.cap}
            options={CAP_OPTIONS}
            onChange={(cap) => patchPicksUi({ cap })}
          />
          <Choices
            label="Set released"
            value={ui.era}
            options={ERA_OPTIONS}
            onChange={(era) => patchPicksUi({ era })}
          />
          <FilterSection label="Rarity">
            <Select
              aria-label="Rarity"
              value={rarity}
              options={rarityChoices}
              onChange={(rarity) => patchPicksUi({ rarity })}
            />
          </FilterSection>
          {added || passed ? (
            <FilterSection label="Also show">
              <div className="choice-wrap">
                {added ? (
                  <Toggle pressed={!ui.hideAdded} onPressedChange={(on) => patchPicksUi({ hideAdded: !on })}>
                    Already added <span>{added}</span>
                  </Toggle>
                ) : null}
                {passed ? (
                  <Toggle
                    pressed={ui.showPassed}
                    onPressedChange={(showPassed) => patchPicksUi({ showPassed })}
                  >
                    Passed <span>{passed}</span>
                  </Toggle>
                ) : null}
              </div>
            </FilterSection>
          ) : null}
          <ResumeComparison close={sheet.hide} />
        </FilterSheet>
      ) : null}
      {/* Pagination must never replace a scrolled grid with the empty layout
          probe. Even one layout read at that height clamps the window to zero. */}
      {shown.length ? (
        <VirtualGrid
          key={scrollKey}
          items={shown}
          renderItem={renderPick}
          ref={grid}
          className="ex-grid"
          scrollKey={scrollKey}
        />
      ) : (
        <div className="ex-grid" ref={grid}>
          <Empty>{filtered ? "No picks match these filters." : "No more cards like these right now."}</Empty>
        </div>
      )}
      {more ? (
        <p className="hint lv-foot" ref={foot}>
          Loading more…
        </p>
      ) : null}
      <p className="hint">
        Use × to pass on a pick or hold a card to give feedback. Picks refresh daily. Price filters use dated
        TCGplayer market prices. Chinese cards show Cardmarket 30-day averages with converted estimates marked
        ≈. Open a card for sources and dates.
      </p>
    </>
  );
}
