import { useNavigate, useSearch } from "@tanstack/react-router";
import { useMemo, useState } from "react";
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

  return (
    <Sheet label="All sets" onClose={onClose}>
      <SheetHead title="All sets" />
      <div className="sheet-form">
        <LanguageSwitch value={lang} onChange={setLang} />
        <SearchInput
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find a set, like Aura Seeker"
          aria-label="Find a set"
          enterKeyHint="search"
        />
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
                  className="min-h-0 w-full items-baseline justify-between gap-3 rounded-none px-0 py-3 text-left font-normal whitespace-normal hover:bg-transparent active:scale-100"
                  aria-pressed={search.set === s.key}
                  onClick={() => {
                    patchLiveUi({ lang });
                    void navigate({
                      to: "/explore",
                      replace: true,
                      search: { ...search, ...browseParams(ui), ...setSelection(s.key, ui.era), lang },
                      state: (prev) => ({ ...prev, overlay: undefined }),
                    });
                  }}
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
