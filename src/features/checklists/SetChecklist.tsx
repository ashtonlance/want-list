import { CardImage } from "~/ui/CardImage";
import { tcgImage } from "~/lib/images";
import { useNavigate } from "@tanstack/react-router";
import { ClipboardListIcon } from "lucide-react";
import { useMemo, useRef, useState, type SubmitEvent } from "react";
import { useOverlayNav } from "~/app/overlayNav";
import { POCKETS, prefs, type Pockets } from "~/app/prefs";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { useAuth } from "~/features/auth/AuthProvider";
import { newBinderId } from "~/features/binders/parse";
import { useBinders } from "~/features/binders/useBinders";
import { useCards } from "~/features/cards/api";
import type { Catalog } from "~/features/catalog/catalog";
import type { BrowseSet } from "~/features/explore/browseSets";
import { cleanName, formatDate, plural } from "~/lib/format";
import { LoadError } from "~/ui/LoadError";
import { Seg } from "~/ui/Seg";
import { Select } from "~/ui/Select";
import { Sheet, SheetHead } from "~/ui/Sheet";
import { buildChecklist, checklistSlots, GROUPS, isCollected, type ChecklistGroup } from "./model";

const LABELS: Record<ChecklistGroup, string> = {
  main: "Main set",
  secret: "Secret rares & bonus cards",
  variants: "Variants",
};
const SHOWS = [
  { value: "missing", label: "Missing only" },
  { value: "all", label: "All printings" },
] as const;
const POCKET_OPTIONS = POCKETS.map((n) => ({ value: n, label: `${n} pockets` }));

interface Props {
  catalog: Catalog;
  set: BrowseSet;
}

/** Launch from a specific set (rather than a mixed-language or all-cards feed). */
export function SetChecklist(props: Props) {
  const [active, setActive] = useState("");
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setActive(props.set.key)}>
        <ClipboardListIcon />
        Checklist
      </Button>
      {active === props.set.key ? <ChecklistSheet {...props} onClose={() => setActive("")} /> : null}
    </>
  );
}

function ChecklistSheet({ catalog, set, onClose }: Props & { onClose: () => void }) {
  const { cards, loaded, failed, retry } = useCards();
  const { open } = useOverlayNav();
  const { ready, canWrite, cantEdit } = useAuth();
  const binder = useBinders();
  const navigate = useNavigate();
  const [show, setShow] = useState<"missing" | "all">("missing");
  const [making, setMaking] = useState(false);
  const [name, setName] = useState(() => cleanName(`${set.name} (${set.jp ? "JP" : "EN"})`));
  const [pockets, setPockets] = useState<Pockets>(9);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const groups = useMemo(() => buildChecklist(catalog, set, cards), [catalog, set, cards]);
  const stats = GROUPS.map((group) => ({
    group,
    all: groups[group],
    shown: show === "all" ? groups[group] : groups[group].filter((row) => !isCollected(row)),
    got: groups[group].filter(isCollected).length,
  }));
  const rows = stats.flatMap(({ shown }) => shown);
  const canMake = ready && (canWrite || cantEdit || binder.local);
  const next = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const label = cleanName(name);
    if (!label || !canMake || !rows.length || busy.current) return;
    busy.current = true;
    setPending(true);
    const id = newBinderId();
    try {
      const ok = await binder.save(
        {
          id,
          name: label,
          pockets,
          slots: checklistSlots(catalog, rows, pockets),
          createdAt: new Date().toISOString(),
          updatedAt: "",
        },
        `Made ${label} with ${plural(rows.length, "card")}`,
      );
      if (!ok) return;
      prefs.binder.set(id);
      onClose();
      await navigate({ to: "/binders" });
    } finally {
      busy.current = false;
      setPending(false);
    }
  };

  return (
    <Sheet label="Set checklist" onClose={onClose} contentKey={making ? "binder" : "checklist"}>
      <SheetHead title={making ? "Make a binder" : `${set.name} checklist`} />
      {!set.released ? (
        <div className="sheet-form">
          <p className="hint">
            {set.jp ? "Japanese" : "English"} · Out {formatDate(set.date)}. The checklist opens at release.
            Unofficial previews don’t count toward completion.
          </p>
        </div>
      ) : making ? (
        <form className="sheet-form" onSubmit={(e) => void next(e)}>
          <p className="hint">
            {plural(rows.length, show === "missing" ? "missing card" : "printing")} ·{" "}
            {binder.local ? "Saved on this device" : "Saved to your shared binders"}. Your want list won’t
            change.
          </p>
          <Label>
            Binder name
            <Input value={name} required autoFocus onChange={(event) => setName(event.target.value)} />
          </Label>
          <Label>
            Pockets per page
            <Select value={pockets} options={POCKET_OPTIONS} onChange={setPockets} />
          </Label>
          <div className="row-btns">
            <Button type="button" onClick={() => setMaking(false)} disabled={pending}>
              Back
            </Button>
            <Button type="submit" variant="default" disabled={!canMake || pending || !cleanName(name)}>
              {pending ? "Saving…" : "Make binder"}
            </Button>
          </div>
        </form>
      ) : (
        <div className="sheet-form">
          <p className="hint">
            {set.jp ? "Japanese" : "English"} · Progress counts catalog printings linked to this list.
            Variants and bonus cards don’t count toward the main set.
          </p>
          {failed ? <LoadError text="Couldn’t load your cards." onRetry={retry} /> : null}
          {!loaded && !failed ? <p className="hint">Loading your cards…</p> : null}
          {loaded ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex w-full flex-wrap gap-4 text-sm">
                  {stats
                    .filter((s) => s.all.length)
                    .map((s) => (
                      <span key={s.group}>
                        {s.group === "secret" ? "Bonus" : s.group === "main" ? "Main" : "Variants"}{" "}
                        <b>
                          {s.got}/{s.all.length}
                        </b>
                      </span>
                    ))}
                </div>
                <Seg label="Checklist display" value={show} options={SHOWS} onChange={setShow} />
                {rows.length ? (
                  <Button size="sm" variant="secondary" onClick={() => setMaking(true)} disabled={!canMake}>
                    Make binder from {show === "missing" ? "missing cards" : "all printings"}
                  </Button>
                ) : null}
              </div>
              {!stats.some(({ all }) => all.length) ? <p className="hint">No printings listed yet.</p> : null}
              {stats
                .filter(({ all }) => all.length)
                .map(({ group, all, shown, got }) => (
                  <section key={group} aria-labelledby={`set-checklist-${group}`}>
                    <h4
                      id={`set-checklist-${group}`}
                      className="mb-2 flex justify-between gap-2 font-semibold"
                    >
                      <span>{LABELS[group]}</span>
                      <span className="num text-muted-foreground">
                        {got} / {all.length} owned
                      </span>
                    </h4>
                    {shown.length ? (
                      <ul className="set-list">
                        {shown.map(({ printing, tracked, rarity }) => (
                          <li key={printing.pid}>
                            <Button
                              className="min-h-11 w-full items-center justify-between gap-3 rounded-none px-0 py-2 text-left font-normal whitespace-normal hover:bg-transparent active:scale-100"
                              variant="ghost"
                              onClick={() => {
                                onClose();
                                open({ live: `cat:${printing.pid}` });
                              }}
                            >
                              <span className="relative w-10 shrink-0 aspect-[5/7] overflow-hidden rounded">
                                <CardImage src={tcgImage(printing.pid)} name={printing.name} />
                              </span>
                              <span className="flex-1">
                                <b>{printing.name}</b>
                                {rarity ? <small className="ml-2">{rarity}</small> : null}
                              </span>
                              <small className="shrink-0">
                                {printing.number ? `#${printing.number} · ` : ""}
                                {tracked?.status === "got" ? "Owned" : tracked ? "Want" : "Missing"}
                              </small>
                              <span aria-hidden="true">›</span>
                            </Button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="hint">Complete.</p>
                    )}
                  </section>
                ))}
            </>
          ) : null}
        </div>
      )}
    </Sheet>
  );
}
