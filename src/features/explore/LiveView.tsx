import { pokemonSuggestions } from "~/ui/pokemonSuggestions";
import { ResumeComparison } from "./ResumeComparison";
import { XIcon } from "lucide-react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOverlayNav } from "~/app/overlayNav";
import { Button } from "~/components/ui/button";
import { Toggle } from "~/components/ui/toggle";
import { formatDate } from "~/lib/format";
import { useAuth } from "~/features/auth/AuthProvider";
import { SetChecklist } from "~/features/checklists/SetChecklist";
import { useCatalog } from "~/features/catalog/catalog";
import { useCollections } from "~/features/cards/useCollections";
import { FEED_ERA_OPTIONS } from "~/features/catalog/era";
import {
  FEED_PRICE_OPTIONS,
  feedRows,
  feedWarmUps,
  priceBand,
  rarityNames,
  type FeedLang,
  type FeedSort,
} from "~/features/catalog/feed";
import { LOOK_OPTIONS } from "~/features/catalog/looks";
import { sameName } from "~/features/catalog/names";
import { feedUpcoming } from "~/features/upcoming/model";
import { useUpcoming } from "~/features/upcoming/useUpcoming";
import { idleSteps } from "~/lib/idle";
import { useDesktop } from "~/lib/useMediaQuery";
import { BrowseHeader } from "./BrowseHeader";
import { Rail, RailAction, RailItem } from "~/ui/Rail";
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
import { LoadError } from "~/ui/LoadError";
import { PokemonSearch } from "~/ui/PokemonSearch";
import { ComingSoon, SoonChip } from "./ComingSoon";
import { ArtistGallery } from "./ArtistGallery";
import { EveryCardFeed } from "./EveryCardFeed";
import { LanguageSwitch } from "./LanguageSwitch";
import { browseSets, includesLanguage, isBrowseSetKey, legacyBrowseSet, type BrowseSet } from "./browseSets";
import { browseParams, resolveBrowseUi, setAfterSwitch, setSelection } from "./browseState";
import { exactSetArtwork } from "./setArtwork";
import { useTdSetArtwork, useTdSets } from "./live";
import { validateLiveSearch, type LiveSearch } from "./search";
import { DEFAULT_LIVE_UI, patchLiveUi, useLiveUi, type LiveUi } from "./state";

const DEBOUNCE_MS = 300;
const SET_CHIPS = 7;
const NO_SETS: ReadonlyMap<string, BrowseSet> = new Map();
const LANG_WORD: Record<FeedLang, string> = { en: "English", jp: "Japanese", both: "English and Japanese" };
type FeedKey = "feedSort" | "look" | "feedPrice" | "era" | "rarity";
const FEED_SORTS: readonly { value: FeedSort; label: string }[] = [
  { value: "new", label: "Newest first" },
  { value: "old", label: "Oldest first" },
  { value: "number", label: "Card number: high to low" },
  { value: "number-asc", label: "Card number: low to high" },
  { value: "rare", label: "Rarest first" },
  { value: "high", label: "Price: high to low" },
  { value: "low", label: "Price: low to high" },
  { value: "name", label: "Name: A to Z" },
];
const SECONDARY_DEFAULTS = { look: "any", rarity: "", feedPrice: "any", era: "any" } as const;
const titleOf = <T,>(options: readonly { value: T; label: string }[], v: T) =>
  options.find((o) => o.value === v)?.label ?? String(v);

const GemBrowse = lazy(() => import("./gems/GemBrowse"));

export function LiveView() {
  const { artist, gems } = useSearch({ from: "/explore/" });
  if (artist) return <ArtistGallery key={artist} artist={artist} />;
  if (gems)
    return (
      <Suspense fallback={<SkeletonGrid className="ex-grid" count={6} />}>
        <GemBrowse code={gems} />
      </Suspense>
    );
  return <Browse />;
}

function Browse() {
  const search = useSearch({
    from: "/explore/",
    select: (s) => validateLiveSearch({ ...s }),
    structuralSharing: true,
  });
  const { q = "", set: requested = "" } = search;
  const navigate = useNavigate({ from: "/explore/" });
  const saved = useLiveUi();
  const tools = useStuck();
  const desktop = useDesktop();
  const { canWrite } = useAuth();
  const { open } = useOverlayNav();
  const catalog = useCatalog();
  const oldLink = !!requested && !isBrowseSetKey(requested);
  const legacySets = useTdSets(oldLink || requested.startsWith("en:"));
  const sets = catalog.data ? browseSets(catalog.data) : NO_SETS;
  const legacyName = oldLink ? legacySets.data?.sets.find((s) => s.id === requested)?.name : undefined;
  const set: string = legacyName ? (legacyBrowseSet(sets, legacyName)?.key ?? requested) : requested;
  const picked = sets.get(set);
  const tdArtwork = useTdSetArtwork(
    picked && !picked.jp && picked.released
      ? legacySets.data?.sets.find((s) => sameName(s.name, picked.name))?.id
      : undefined,
  );
  const alternateImages = useMemo(
    () => (catalog.data && tdArtwork.data ? exactSetArtwork(catalog.data, set, tdArtwork.data) : undefined),
    [catalog.data, set, tdArtwork.data],
  );
  const waitingLegacy = oldLink && legacySets.isPending;
  const ui = useMemo(() => resolveBrowseUi(saved, search, set), [saved, search, set]);
  const base = useMemo(
    () => ({
      lang: ui.lang,
      sort: ui.feedSort,
      ...priceBand(ui.feedPrice),
      unpriced: ui.feedPrice === "unpriced",
      rarity: ui.rarity,
      look: ui.look,
      era: ui.era,
      q,
      set,
    }),
    [ui.lang, ui.feedSort, ui.feedPrice, ui.rarity, ui.look, ui.era, q, set],
  );
  const rows = useMemo(
    () => (catalog.data && !waitingLegacy ? feedRows(catalog.data, base) : null),
    [catalog.data, base, waitingLegacy],
  );
  const previews = useUpcoming().feed;
  const unofficial = useMemo(
    () => feedUpcoming(previews, catalog.data, ui, q, set),
    [previews, catalog.data, ui, q, set],
  );
  const suggestion =
    rows && !rows.length && q && !unofficial.length
      ? pokemonSuggestions(q).find((s) => s.kind === "Close match")
      : null;
  const total = (rows?.length ?? 0) + unofficial.length;
  const qMatchesJapanese = useMemo(
    () =>
      !!q &&
      !set &&
      ui.lang === "en" &&
      total === 0 &&
      !!catalog.data &&
      feedRows(catalog.data, { ...base, lang: "jp" }).length > 0,
    [q, set, ui.lang, total, catalog.data, base],
  );

  useEffect(() => {
    if (!catalog.data) return;
    return idleSteps(feedWarmUps(catalog.data, ui.lang));
  }, [catalog.data, ui.lang]);

  // Keep the URL authoritative, so a copied result doesn't depend on the recipient's saved filters.
  const update = useCallback(
    (delta: LiveSearch, replace = true) => {
      void navigate({
        search: (prev) => ({ ...prev, ...browseParams(ui), set: set || undefined, ...delta }),
        replace,
        resetScroll: false,
      });
    },
    [navigate, set, ui],
  );
  const toTop = () => window.scrollTo({ top: 0 });
  const chooseLanguage = (lang: FeedLang) => {
    if (lang === ui.lang) return;
    patchLiveUi({ lang });
    const nextSet = setAfterSwitch(set, lang);
    update({ ...(set && !nextSet ? setSelection(undefined, ui.era) : {}), lang }, false);
    toTop();
  };
  const chooseSet = (key: string) => {
    if (key === set && (key || ui.era !== "soon")) return;
    update(setSelection(key, ui.era), false);
    toTop();
  };
  const feed =
    <K extends FeedKey>(key: K) =>
    (value: LiveUi[K]) => {
      const next = { ...ui, [key]: value };
      update(browseParams(next));
      toTop();
    };
  const clearFilters = (includeSet: boolean, includeSort = false) => {
    const next = {
      ...ui,
      ...SECONDARY_DEFAULTS,
      feedSort: includeSort || includeSet ? (set && !includeSet ? "number" : "new") : ui.feedSort,
    };
    update({ ...browseParams(next), set: includeSet ? undefined : set || undefined });
    toTop();
  };

  const input = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState(q);
  const [seen, setSeen] = useState(q);
  if (q !== seen) {
    setSeen(q);
    if (typed.trim() !== q) setTyped(q);
  }
  const commit = useCallback(
    (s: string) => {
      if (s !== q && (!s || s.length >= 2)) update({ q: s || undefined });
    },
    [q, update],
  );
  useEffect(() => {
    const s = typed.trim();
    if (s && s.length < 3) return;
    const t = setTimeout(() => commit(s), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [typed, commit]);

  const sheet = useFilterSheet();
  const { collections } = useCollections();
  const chipSets = useMemo(() => {
    const result = [...sets.values()]
      .filter((s) => s.released && s.date && includesLanguage(ui.lang, s.jp))
      .slice(0, SET_CHIPS);
    if (picked && !result.some((s) => s.key === picked.key)) result.push(picked);
    return result;
  }, [sets, ui.lang, picked]);
  const rarity = (ui.rarity && catalog.data?.rarities.find((r) => sameName(r, ui.rarity))) || "";
  const rarityOptions = useMemo(
    () => [
      { value: "", label: "Any rarity" },
      ...(catalog.data && (desktop || sheet.open) ? rarityNames(catalog.data) : []).map((name) => ({
        value: name,
        label: name,
      })),
    ],
    [catalog.data, desktop, sheet.open],
  );
  const sorted = ui.feedSort !== (set ? "number" : DEFAULT_LIVE_UI.feedSort);
  const active: ActiveFilter[] = [
    ...(set && !picked ? [{ key: "set", label: legacyName || requested, clear: () => chooseSet("") }] : []),
    ...(ui.look !== "any"
      ? [{ key: "look", label: titleOf(LOOK_OPTIONS, ui.look), clear: () => feed("look")("any") }]
      : []),
    ...(ui.feedPrice !== "any"
      ? [
          {
            key: "price",
            label: titleOf(FEED_PRICE_OPTIONS, ui.feedPrice),
            clear: () => feed("feedPrice")("any"),
          },
        ]
      : []),
    ...(ui.era !== "any"
      ? [{ key: "era", label: titleOf(FEED_ERA_OPTIONS, ui.era), clear: () => feed("era")("any") }]
      : []),
    ...(ui.rarity ? [{ key: "rarity", label: rarity || ui.rarity, clear: () => feed("rarity")("") }] : []),
  ];
  const soon = !set && ui.era === "soon";
  const showGems = () => {
    void navigate({ search: { gems: "all", q: q || undefined } });
    toTop();
  };
  const language = <LanguageSwitch value={ui.lang} onChange={chooseLanguage} onGems={showGems} />;
  const filters = (
    <div className="flex flex-col gap-2 px-3 pb-2">
      <h2 className="side-head px-0">Filters</h2>
      <Select aria-label="Set released" value={ui.era} options={FEED_ERA_OPTIONS} onChange={feed("era")} />
      <Select aria-label="Rarity" value={rarity} options={rarityOptions} onChange={feed("rarity")} />
      <Select aria-label="Card look" value={ui.look} options={LOOK_OPTIONS} onChange={feed("look")} />
      <Select
        aria-label="Price"
        value={ui.feedPrice}
        options={FEED_PRICE_OPTIONS}
        onChange={feed("feedPrice")}
      />
    </div>
  );

  const searchTools = (
    <>
      <form
        className="flex min-w-0 flex-1"
        role="search"
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          input.current?.blur();
          commit(typed.trim());
        }}
      >
        <PokemonSearch
          ref={input}
          wrapClassName="flex-1"
          placeholder={
            !desktop ? "Search name or #" : picked ? `Search ${picked.name}` : "Search cards, sets or numbers"
          }
          aria-label="Search live cards"
          enterKeyHint="search"
          value={typed}
          onValueChange={setTyped}
          onChoose={(name) => {
            setTyped(name);
            commit(name);
          }}
        />
      </form>
      <FilterButton on={active.length > 0 || sorted} onClick={sheet.show} />
    </>
  );
  return (
    <>
      {!desktop ? (
        <BrowseHeader
          lang={ui.lang}
          onLanguage={chooseLanguage}
          onGems={showGems}
          scope={picked?.name ?? "All sets"}
          onScope={() => open({ panel: "sets" })}
        >
          {searchTools}
        </BrowseHeader>
      ) : (
        <div className="ex-tools" ref={tools}>
          <div className="ex-bar">{searchTools}</div>
          <Rail
            label="Sets"
            sideBefore={
              <section className="px-3 pb-2">
                <h2 className="side-head px-0">Language</h2>
                {language}
              </section>
            }
            sideAfter={filters}
          >
            <RailItem label="Every card" pressed={!set && !soon} onPick={() => chooseSet("")} />
            {catalog.data ? (
              <SoonChip
                cat={catalog.data}
                lang={ui.lang}
                on={soon}
                onClick={() => {
                  update({ set: undefined, era: soon ? "any" : "soon" });
                  toTop();
                }}
              />
            ) : null}
            {chipSets.map((s) => (
              <RailItem
                key={s.key}
                label={s.name}
                pressed={set === s.key}
                onPick={() => chooseSet(s.key)}
                sub={ui.lang === "both" ? (s.jp ? "JP" : "EN") : undefined}
              />
            ))}
            <RailAction onClick={() => open({ panel: "sets" })}>All sets</RailAction>
          </Rail>
          <ActiveFilters items={active} onClearAll={() => clearFilters(!picked)} />
          {(q || set) && !picked && rows ? (
            <p className="ex-meta" aria-live="polite">
              {total.toLocaleString()} {LANG_WORD[ui.lang]} {total === 1 ? "card" : "cards"}
              {q ? ` matching “${q}”` : ""}
            </p>
          ) : null}
        </div>
      )}
      <span role="status" className="sr-only">
        {[
          LANG_WORD[ui.lang],
          picked?.name ?? "All sets",
          ...active.filter((f) => f.key !== "set").map((f) => f.label),
          FEED_SORTS.find((s) => s.value === ui.feedSort)?.label,
          rows ? `${rows.length} cards` : "",
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
      {!desktop && active.length ? (
        <ActiveFilters items={active} onClearAll={() => clearFilters(!picked)} />
      ) : null}
      {!desktop && picked && catalog.data ? (
        <section className="flex items-center gap-2 min-h-11" aria-label="Selected set">
          <div className="min-w-0 flex-1">
            <h2 className="sr-only">{picked.name}</h2>
            <p className="ex-meta" aria-live="polite">
              {total.toLocaleString()} {total === 1 ? "card" : "cards"}
              {ui.feedSort === "number"
                ? " · High # first"
                : ui.feedSort === "number-asc"
                  ? " · Low # first"
                  : null}
              {!picked.released ? " · " + formatDate(picked.date) : null}
            </p>
          </div>
          <SetChecklist catalog={catalog.data} set={picked} />
          <Button size="icon" variant="ghost" aria-label="Clear selected set" onClick={() => chooseSet("")}>
            <XIcon />
          </Button>
        </section>
      ) : !desktop && q && rows ? (
        <p aria-live="polite" className="ex-meta">
          {total.toLocaleString()} {LANG_WORD[ui.lang]} {total === 1 ? "card" : "cards"}
        </p>
      ) : null}
      {desktop && picked ? (
        <section className="ex-set-head" aria-label="Selected set">
          <div className="min-w-0">
            <h2>{picked.name}</h2>
            <p className="ex-meta">
              {picked.jp ? "Japanese" : "English"}
              {picked.released
                ? ` · ${picked.count.toLocaleString()} ${picked.count === 1 ? "card" : "cards"}`
                : ` · Upcoming · ${formatDate(picked.date)}`}
            </p>
            {rows && (q || active.length > 0) ? (
              <p className="ex-meta" aria-live="polite">
                {total.toLocaleString()} {total === 1 ? "result" : "results"}
                {q ? ` matching “${q}”` : ""}
              </p>
            ) : null}
          </div>
          <div className="ex-set-actions">
            {catalog.data ? <SetChecklist catalog={catalog.data} set={picked} /> : null}
            <Toggle
              size="sm"
              pressed={ui.look === "fullart"}
              onPressedChange={(on) => feed("look")(on ? "fullart" : "any")}
            >
              Full art
            </Toggle>
            <Button size="sm" variant="ghost" aria-label="Clear selected set" onClick={() => chooseSet("")}>
              All cards
            </Button>
          </div>
        </section>
      ) : null}
      {sheet.open ? (
        <FilterSheet
          onClose={sheet.hide}
          onReset={() => clearFilters(false, true)}
          changed={active.some((f) => f.key !== "set") || sorted}
          showLabel={rows ? `Show ${total.toLocaleString()} ${total === 1 ? "card" : "cards"}` : "Done"}
        >
          <details>
            <summary className="cursor-pointer min-h-11 py-3 font-semibold">
              Sort · {FEED_SORTS.find((s) => s.value === ui.feedSort)?.label}
            </summary>
            <Choices label="Sort" value={ui.feedSort} options={FEED_SORTS} onChange={feed("feedSort")} />
          </details>
          <Choices label="Card look" value={ui.look} options={LOOK_OPTIONS} onChange={feed("look")} />
          <Choices
            label="Price"
            value={ui.feedPrice}
            options={FEED_PRICE_OPTIONS}
            onChange={feed("feedPrice")}
          />
          <Choices label="Set released" value={ui.era} options={FEED_ERA_OPTIONS} onChange={feed("era")} />
          <FilterSection label="Rarity">
            <Select
              aria-label="Rarity in filter sheet"
              value={rarity}
              options={rarityOptions}
              onChange={feed("rarity")}
            />
          </FilterSection>
          {canWrite ? (
            <FilterSection label="Quick add goes to">
              <Select
                aria-label="Collection for added cards"
                value={ui.addTo}
                options={[
                  { value: "", label: "No collection" },
                  ...collections.map((c) => ({ value: c.name, label: c.name })),
                ]}
                onChange={(addTo) => patchLiveUi({ addTo })}
              />
            </FilterSection>
          ) : null}
          <ResumeComparison close={sheet.hide} />
        </FilterSheet>
      ) : null}
      {catalog.isError && !catalog.data ? (
        <LoadError
          text="Couldn't load every card. Check your connection and try again."
          onRetry={() => void catalog.refetch()}
        />
      ) : oldLink && legacySets.isError ? (
        <LoadError
          text="Couldn't identify the set in this older link."
          onRetry={() => void legacySets.refetch()}
        />
      ) : rows && catalog.data ? (
        <>
          {!q && (soon || (picked && !picked.released)) ? (
            <ComingSoon cat={catalog.data} rows={rows} previews={unofficial} lang={ui.lang} set={set} />
          ) : null}
          {!q && (soon || (picked && !picked.released)) && !total ? null : (
            <EveryCardFeed
              key={`${set}:${q}`}
              cat={catalog.data}
              rows={rows}
              alternateImages={alternateImages}
              lang={ui.lang}
              q={q}
              filtered={active.length > 0}
              upcoming={unofficial}
              sort={ui.feedSort}
              emptyAction={
                suggestion ? (
                  <Button
                    onClick={() => {
                      setTyped(suggestion.value);
                      commit(suggestion.value);
                    }}
                  >
                    Did you mean {suggestion.name}?
                  </Button>
                ) : qMatchesJapanese ? (
                  <Button variant="secondary" size="sm" onClick={() => chooseLanguage("jp")}>
                    Show Japanese results
                  </Button>
                ) : undefined
              }
              scrollKey={`live:all:${JSON.stringify([q, set, browseParams(ui)])}`}
            />
          )}
        </>
      ) : (
        <SkeletonGrid className="ex-grid" count={6} />
      )}
    </>
  );
}
