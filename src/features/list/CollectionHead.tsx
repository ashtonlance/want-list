import { LayoutGridIcon, ListIcon } from "lucide-react";
import { useDesktop } from "~/lib/useMediaQuery";
import { useState, type SubmitEvent } from "react";
import { POCKETS, prefs } from "~/app/prefs";
import { collectionCards } from "~/features/cards/collections";
import { useCollectionWrites } from "~/features/cards/useCollections";
import { isGot, priceOf } from "~/features/cards/pricing";
import type { Card } from "~/features/cards/types";
import { cleanName, formatMoney } from "~/lib/format";
import { useStore } from "~/lib/store";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Seg } from "~/ui/Seg";
import { Select } from "~/ui/Select";
import { useToast } from "~/ui/Toast";
import { patchListUi, showCollection, startSelecting, useListUi } from "./state";

const VIEWS = [
  { value: "list", label: "List" },
  { value: "binder", label: "Collection checklist" },
] as const;
/** A name field in an inline form: it takes the room left on the line, and wraps under below 180px. */
const inlineInput = "w-auto flex-[1_1_180px]";
const POCKET_OPTIONS = POCKETS.map((n) => ({ value: n, label: `${n}-pocket pages` }));

/** Names a new collection, then starts picking its cards. */
function NewCollectionForm() {
  const [name, setName] = useState("");
  const { toast } = useToast();
  const submit = (e: SubmitEvent) => {
    e.preventDefault();
    const n = cleanName(name);
    if (!n) return;
    startSelecting(n, null);
    toast(`Tap cards to add them to ${n}`);
  };
  return (
    <div className="panel collhead">
      <p className="hint" style={{ margin: 0, flexBasis: "100%" }}>
        A collection is any group you&apos;re working on: a binder spread, a Pokémon, an artist. After naming
        it, tap the cards that belong, then Add to collection.
      </p>
      <form className="inline-form" autoComplete="off" onSubmit={submit}>
        <Input
          className={inlineInput}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name it, e.g. Gengar binder or Kanto starters"
          aria-label="New collection name"
          autoFocus
        />
        <Button size="sm" variant="default" type="submit">
          Create and pick cards
        </Button>
        <Button size="sm" onClick={() => patchListUi({ collForm: null })}>
          Cancel
        </Button>
      </form>
    </div>
  );
}

function RenameForm({ name, onRename }: { name: string; onRename: (to: string) => void }) {
  const [value, setValue] = useState(name);
  return (
    <form
      className="inline-form"
      onSubmit={(e) => {
        e.preventDefault();
        onRename(cleanName(value));
      }}
    >
      <Input
        className={inlineInput}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-label="New name"
        autoFocus
      />
      <Button size="sm" variant="default" type="submit">
        Rename
      </Button>
      <Button size="sm" onClick={() => patchListUi({ collForm: null })}>
        Cancel
      </Button>
    </form>
  );
}

interface Props {
  cards: readonly Card[];
  coll: string | null;
  canWrite: boolean;
}

/** The panel above the list for the collection on screen: progress, view, and changes to the collection. */
export function CollectionHead({ cards, coll, canWrite }: Props) {
  const ui = useListUi();
  const view = useStore(prefs.view);
  const pockets = useStore(prefs.pockets);
  const writes = useCollectionWrites();
  const desktop = useDesktop();

  if (!coll) return ui.collForm === "new" ? <NewCollectionForm /> : null;

  const inColl = collectionCards(cards, coll);
  const got = inColl.filter(isGot).length;
  const wanted = inColl.filter((c) => !isGot(c));
  const cost = wanted.reduce((s, c) => s + (priceOf(c) ?? 0), 0);
  const hasGemGuide = wanted.some((c) => c.lang === "CN" && priceOf(c) == null);
  const unpriced = wanted.filter((c) => priceOf(c) == null).length;
  const pct = inColl.length ? Math.round((got / inColl.length) * 100) : 0;

  if (!desktop)
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <strong className="text-sm">
            {got} / {inColl.length} owned
          </strong>
          <div className="bar max-w-24 flex-1" role="img" aria-label={`${pct}% collected`}>
            <i style={{ width: String(pct) + "%", background: "var(--owned)" }} />
          </div>
        </div>
        <Button
          size="sm"
          variant="ghost"
          aria-pressed={view === "binder"}
          onClick={() => prefs.view.set(view === "binder" ? "list" : "binder")}
        >
          {view === "binder" ? (
            <>
              <ListIcon size={16} />
              List
            </>
          ) : (
            <>
              <LayoutGridIcon size={16} />
              Collection checklist
            </>
          )}
        </Button>
        {view === "binder" ? (
          <Select
            aria-label="Pockets per page"
            className="w-full"
            value={pockets}
            options={POCKET_OPTIONS}
            onChange={(n) => prefs.pockets.set(n)}
          />
        ) : null}
      </div>
    );
  const rename = (to: string) => {
    patchListUi({ collForm: null });
    void writes.rename(coll, to);
  };
  const remove = () => {
    showCollection(null);
    void writes.remove(coll);
  };

  return (
    <div className="collhead">
      <div className="progress">
        <div className="coll-progress-count">
          <strong>
            {got} of {inColl.length}
          </strong>{" "}
          collected
        </div>
        <div className="bar" role="img" aria-label={`${pct}% collected`}>
          <i style={{ width: `${pct}%` }} />
        </div>
        {wanted.length ? (
          <small>
            {wanted.length > unpriced
              ? `${formatMoney(cost)} estimated for priced wants`
              : hasGemGuide
                ? "Gem Pack estimates excluded"
                : "No prices yet"}
            {unpriced ? ` · ${unpriced} ${hasGemGuide ? "outside total" : "unpriced"}` : ""}
          </small>
        ) : null}
      </div>
      <div className="collops">
        <Seg label="View" value={view} options={VIEWS} onChange={(v) => prefs.view.set(v)} />
        {view === "binder" ? (
          <Select
            aria-label="Pockets per page"
            className="w-auto"
            selectClassName="min-h-9 py-1.5 leading-[1.2]"
            value={pockets}
            options={POCKET_OPTIONS}
            onChange={(n) => prefs.pockets.set(n)}
          />
        ) : null}
        {canWrite && ui.collForm === "rename" ? (
          <RenameForm key={coll} name={coll} onRename={rename} />
        ) : null}
        {canWrite && ui.collForm !== "rename" ? (
          <>
            <Button size="sm" onClick={() => startSelecting(coll, coll)}>
              Choose from My list
            </Button>
            <Button size="sm" onClick={() => patchListUi({ collForm: "rename" })}>
              Rename
            </Button>
            {ui.confirmDelete ? (
              <>
                {/* The safe choice comes first, as in every confirm. */}
                <Button size="sm" onClick={() => patchListUi({ confirmDelete: false })}>
                  Keep
                </Button>
                <Button size="sm" variant="destructive" onClick={remove}>
                  Yes, delete
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                variant="destructive"
                title="Removes the tag. Your cards stay on the list."
                onClick={() => patchListUi({ confirmDelete: true })}
              >
                Delete collection
              </Button>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}
