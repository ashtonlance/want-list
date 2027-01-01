import { useMemo, useState } from "react";
import { prefs } from "~/app/prefs";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Toggle } from "~/components/ui/toggle";
import { useCards } from "../cards/api";
import { LIST_SORTS } from "../cards/filters";
import { clearFacets, facetCount, priceBounds, type Facets } from "../cards/listFacets";
import { nameKey } from "../catalog/names";
import { formatDate, plural } from "~/lib/format";
import { useStore } from "~/lib/store";
import { Seg } from "~/ui/Seg";
import { Select } from "~/ui/Select";
import { Sheet, SheetHead } from "~/ui/Sheet";
import { patchListUi, stopSelecting, useListUi } from "./state";
import { useActiveCollection } from "./useActiveCollection";
import { useListResults } from "./useListResults";

const LAYOUTS = [
  { value: "grid", label: "Grid" },
  { value: "rows", label: "List" },
] as const;
const LANGUAGES = [
  { value: "any", label: "Any" },
  { value: "EN", label: "EN" },
  { value: "JP", label: "JP" },
  { value: "CN", label: "CN" },
] as const;
const ranges = [
  ["≤ $5", "", "5"],
  ["≤ $20", "", "20"],
  ["$50+", "50", ""],
] as const;

function choices(label: string, values: string[], selected: string, exact = false) {
  const unique = new Map<string, string>();
  for (const s of [...values, selected]) if (s) unique.set(exact ? s : nameKey(s), s);
  return [
    { value: "", label: "Any " + label },
    ...[...unique.values()].sort((a, b) => a.localeCompare(b)).map((value) => ({ value, label: value })),
  ];
}

export function OptionsSheet({ onClose }: { onClose: () => void }) {
  const ui = useListUi();
  const { cards } = useCards();
  const coll = useActiveCollection();
  const currentSort = useStore(prefs.sort);
  const currentLayout = useStore(prefs.layout);
  const [sort, setSort] = useState(currentSort);
  const [layout, setLayout] = useState(currentLayout);
  const [draft, setDraft] = useState(ui.facets);
  const patch = (change: Partial<Facets>) => setDraft((prev) => ({ ...prev, ...change }));
  const { rows, scope, prints, loading, metaLoading, metaError, hasGems, fx, guidePending } = useListResults(
    cards,
    ui,
    coll,
    sort,
    ui.q,
    draft,
  );
  const { error } = priceBounds(draft);
  const options = useMemo(() => {
    const data = Array.from(prints?.values() ?? []);
    return {
      set: choices(
        "set",
        scope.map((c) => c.set),
        draft.set,
        true,
      ),
      artist: choices(
        "artist",
        data.map((d) => d.artist),
        draft.artist,
      ),
      rarity: choices(
        "rarity",
        data.map((d) => d.rarity),
        draft.rarity,
      ),
    };
  }, [scope, prints, draft.set, draft.artist, draft.rarity]);
  const apply = () => {
    if (error || loading) return;
    if (currentSort !== sort) prefs.sort.set(sort);
    if (currentLayout !== layout) prefs.layout.set(layout);
    if (ui.facets !== draft) patchListUi({ facets: draft });
    onClose();
  };
  return (
    <Sheet label="Filter and sort" onClose={onClose}>
      <SheetHead title="Filter and sort" />
      <div className="detail-scroll" role="region" aria-label="List options" tabIndex={0}>
        <div className="sheet-form gap-4 [&_[data-slot=toggle-group-item]]:min-h-11 [&_[data-slot=toggle-group-item]]:px-1 [&_[data-slot=toggle-group-item]]:whitespace-normal [&_[data-slot=toggle]]:min-h-11 [&_[data-slot=toggle]]:px-2.5 min-[360px]:[&_[data-slot=toggle]]:px-3.5">
          <section aria-label="Price in US dollars" className="grid gap-2">
            <div className="flex items-baseline justify-between gap-1">
              <b>Price</b>
              <span className="text-xs text-muted-foreground">USD per card</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["min", "max"] as const).map((k) => (
                <Label key={k} className="relative">
                  <span className="sr-only">{k === "min" ? "Minimum price" : "Maximum price"}</span>
                  <span aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-base">
                    $
                  </span>
                  <Input
                    className="pl-7 tabular-nums"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={k === "min" ? "Min" : "Max"}
                    aria-invalid={!!error}
                    aria-describedby={error ? "price-error" : "price-note"}
                    value={draft[k]}
                    onChange={(e) => patch({ [k]: e.target.value, missing: false })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") apply();
                    }}
                  />
                </Label>
              ))}
            </div>
            {error ? (
              <span className="text-sm text-destructive" id="price-error" role="alert">
                {error}
              </span>
            ) : null}
            <div className="flex flex-wrap gap-1.5">
              {ranges.map(([label, min, max]) => (
                <Toggle
                  key={label}
                  pressed={draft.min === min && draft.max === max}
                  onPressedChange={(on) => patch({ min: on ? min : "", max: on ? max : "", missing: false })}
                >
                  {label}
                </Toggle>
              ))}
              <Toggle
                pressed={draft.missing}
                onPressedChange={(missing) => patch({ missing, min: "", max: "" })}
              >
                No USD
              </Toggle>
            </div>
            <p id="price-note" className="m-0 text-[13px] leading-snug text-muted-foreground">
              {ui.q.trim() || ui.status === "all"
                ? "List price for Want, value per copy for Got."
                : ui.status === "want"
                  ? "Uses the listed price."
                  : "Uses current value per copy."}
              {hasGems
                ? guidePending
                  ? " Checking Gem estimates…"
                  : fx
                    ? " Includes Gem estimates in USD at the " + formatDate(fx.date) + " ECB rate."
                    : " Gem estimates unavailable. Euro-only cards count as No USD."
                : ""}
            </p>
          </section>
          <section className="grid gap-2 border-t border-border pt-3" aria-label="Printing">
            <b>Language</b>
            <Seg
              label="Language"
              options={LANGUAGES}
              value={draft.language}
              onChange={(language) => patch({ language })}
            />
            <div className="flex flex-wrap gap-2">
              <Toggle pressed={draft.fullArt} onPressedChange={(fullArt) => patch({ fullArt })}>
                Full art
              </Toggle>
              <Toggle pressed={draft.priority} onPressedChange={(priority) => patch({ priority })}>
                Priority only
              </Toggle>
              {draft.copies || scope.some((c) => c.status === "got" && (c.owned?.qty ?? 1) > 1) ? (
                <Toggle pressed={draft.copies} onPressedChange={(copies) => patch({ copies })}>
                  2+ copies
                </Toggle>
              ) : null}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {(["set", "artist", "rarity"] as const).map((k) => (
                <Label key={k} className={k === "set" ? "sm:col-span-2" : ""}>
                  {{ set: "Set", artist: "Artist", rarity: "Rarity" }[k]}
                  <Select
                    value={draft[k]}
                    options={options[k]}
                    disabled={options[k].length === 1}
                    onChange={(v) => patch({ [k]: v })}
                  />
                </Label>
              ))}
            </div>
            {metaError || metaLoading ? (
              <span role="status" className="text-sm text-muted-foreground">
                {metaError ? "Some printing details are unavailable." : "Loading artists and rarities…"}
              </span>
            ) : null}
          </section>
          <section className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2" aria-label="View">
            <Label>
              Sort by
              <Select aria-label="Sort" value={sort} options={LIST_SORTS} onChange={setSort} />
            </Label>
            <div className="field">
              <span>Layout</span>
              <Seg label="Layout" value={layout} options={LAYOUTS} onChange={setLayout} />
            </div>
          </section>
          {ui.selecting ? (
            <Button
              onClick={() => {
                stopSelecting();
                onClose();
              }}
            >
              Stop selecting
            </Button>
          ) : null}
        </div>
      </div>
      <div className="flex gap-2 border-t border-border pt-3 pb-[max(12px,env(safe-area-inset-bottom,0px))]">
        <Button
          className="flex-1"
          disabled={!facetCount(draft)}
          title="Reset filters"
          onClick={() => setDraft(clearFacets)}
        >
          Reset
        </Button>
        <Button className="flex-2" variant="default" disabled={!!error || loading} onClick={apply}>
          <span aria-live="polite">
            {loading ? "Loading…" : error ? "Check price" : "Show " + plural(rows.length, "card")}
          </span>
        </Button>
      </div>
    </Sheet>
  );
}
