import { useNavigate, useSearch } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useDesktop } from "~/lib/useMediaQuery";
import { Button } from "~/components/ui/button";
import { Sheet, SheetHead } from "~/ui/Sheet";
import { LoadError } from "~/ui/LoadError";
import { SearchInput } from "~/ui/SearchInput";
import { useCatalog } from "~/features/catalog/catalog";
import { formatDate } from "~/lib/format";
import { browseSets, includesLanguage } from "./browseSets";
import { LanguageSwitch } from "./LanguageSwitch";
import { browseParams, resolveBrowseUi, setSelection } from "./browseState";
import { validateLiveSearch } from "./search";
import { patchLiveUi, useLiveUi } from "./state";

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Every announced or listed set in the same catalog and language scope as Explore results. */
export function SetsSheet({ onClose }: { onClose: () => void }) {
  const desktop = useDesktop();
  const query = useCatalog();
  const raw = useSearch({ strict: false });
  const search = validateLiveSearch(raw);
  const ui = resolveBrowseUi(useLiveUi(), search, search.set ?? "");
  const navigate = useNavigate();
  const [lang, setLang] = useState(ui.lang);
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    if (!query.data) return [];
    const words = fold(q).split(/\s+/).filter(Boolean);
    return [...browseSets(query.data).values()].filter(
      (s) => includesLanguage(lang, s.jp) && words.every((w) => fold(s.name).includes(w)),
    );
  }, [query.data, lang, q]);

  function showGems() {
    void navigate({
      to: "/explore",
      replace: true,
      search: { gems: "all", q: search.q },
      state: (prev) => ({ ...prev, overlay: undefined }),
    });
  }

  function pick(key?: string, upcoming = false) {
    patchLiveUi({ lang });
    void navigate({
      to: "/explore",
      replace: true,
      search: {
        ...search,
        ...browseParams(ui),
        ...setSelection(key, ui.era),
        ...(upcoming ? { era: "soon" as const } : {}),
        lang,
      },
      state: (prev) => ({ ...prev, overlay: undefined }),
    });
  }
  return (
    <Sheet label="All sets" onClose={onClose}>
      <SheetHead title="Sets & languages" />
      <div className="sheet-form">
        <LanguageSwitch value={lang} onChange={setLang} onGems={desktop ? undefined : showGems} />
        <SearchInput
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find a set, like Aura Seeker"
          aria-label="Find a set"
          enterKeyHint="search"
        />
        {!desktop && !q.trim() ? (
          <div className="flex gap-2">
            <Button
              className="flex-1 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
              aria-pressed={!search.set && ui.era !== "soon"}
              onClick={() => pick()}
            >
              Every card
            </Button>
            <Button
              className="flex-1 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
              aria-pressed={!search.set && ui.era === "soon"}
              onClick={() => pick(undefined, true)}
            >
              Upcoming
            </Button>
          </div>
        ) : null}
        {query.isError && !query.data ? (
          <LoadError
            text="Couldn't load the sets. Check your connection and try again."
            onRetry={() => void query.refetch()}
          />
        ) : !query.data ? (
          <p className="hint">Loading sets…</p>
        ) : shown.length ? (
          <ul className="set-list">
            {shown.map((s) => (
              <li key={s.key}>
                <Button
                  variant="ghost"
                  className="min-h-0 max-lg:min-h-11 max-lg:aria-pressed:text-primary max-lg:aria-pressed:bg-secondary w-full items-baseline justify-between gap-3 rounded-none px-0 py-3 text-left font-normal whitespace-normal hover:bg-transparent active:scale-100"
                  aria-pressed={search.set === s.key}
                  onClick={() => pick(s.key)}
                >
                  <b>{s.name}</b>
                  <small>
                    {lang === "both" ? (s.jp ? "JP · " : "EN · ") : ""}
                    {s.released ? `${s.count.toLocaleString()} cards` : `Upcoming · ${formatDate(s.date)}`}
                  </small>
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">{q.trim() ? `No set matches “${q.trim()}”.` : "No sets in this language."}</p>
        )}
      </div>
    </Sheet>
  );
}
