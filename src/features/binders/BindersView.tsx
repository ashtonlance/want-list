import { CardImage } from "~/ui/CardImage";
import { Select } from "~/ui/Select";
import { PlusIcon } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useOverlayNav } from "~/app/overlayNav";
import { useMemo, useState } from "react";
import { prefs } from "~/app/prefs";
import { useAuth } from "~/features/auth/AuthProvider";
import { useCards } from "~/features/cards/api";
import { collectionCards } from "~/features/cards/collections";
import { formatMoney, plural } from "~/lib/format";
import { useScrollRestoration } from "~/lib/scroll";
import { useStore } from "~/lib/store";
import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Rail, RailAction, RailItem } from "~/ui/Rail";
import { Empty, EmptyDescription } from "~/components/ui/empty";
import { SignInLink } from "~/features/auth/SignInHint";
import { LoadError } from "~/ui/LoadError";
import { SkeletonGrid } from "~/ui/Skeleton";
import { BinderPages } from "./BinderPages";
import { BinderSheet, type BinderSheetActions } from "./BinderSheet";
import { newBinderId } from "./parse";
import { emptySlots, pageCount, startingSlots, slotInfo, swapSlots, withSlot, type SlotInfo } from "./slots";
import type { Binder } from "./types";
import { useAddToList } from "./useAddToList";
import { setBinderPage, useBinderPage } from "./state";
import { useBinderSheet } from "./useBinderSheet";
import { useBinders } from "./useBinders";
import { useDesktop, useMediaQuery } from "~/lib/useMediaQuery";
import { useSlotChange } from "./useSlotChange";

/** Binders: lay out pages from cards on the list or any card in the catalog. */
export function BindersView() {
  const {
    binders,
    loaded,
    failed,
    retry,
    local,
    save,
    remove,
    deviceOnly,
    moveDeviceBinders,
    discardDeviceBinders,
  } = useBinders();
  const { cards } = useCards();
  const { canWrite, email } = useAuth();
  const navigate = useNavigate();
  const { open } = useOverlayNav();
  const addToList = useAddToList();
  const changeSlots = useSlotChange(save, binders, local);
  const curId = useStore(prefs.binder);
  const binder = binders.find((b) => b.id === curId) ?? binders[0] ?? null;
  const wantedPage = useBinderPage(binder?.id);
  const setPage = (page: number) => {
    if (binder) setBinderPage(binder.id, page);
  };
  const [moving, setMoving] = useState<number | null>(null);
  const { sheet, open: openSheet, close: closeSheet } = useBinderSheet();
  const desktop = useDesktop();
  const mobile = useMediaQuery("(max-width:620px)");
  const [zoomedOut, setZoomedOut] = useState(false);
  const per = mobile && (!zoomedOut || !binder || pageCount(binder) === 1) ? 1 : 2;
  const mouse = useMediaQuery("(hover: hover) and (pointer: fine)");
  useScrollRestoration(`binders:${binder?.id ?? ""}`, loaded);

  const cardsById = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const infos = useMemo(
    () => (binder ? binder.slots.map((s) => slotInfo(s, cardsById)) : []),
    [binder, cardsById],
  );
  const canScan = canWrite && !local;
  const scan = () => void navigate({ to: "/binders/scan" });

  const choose = (id: string | null) => {
    prefs.binder.set(id);
    setMoving(null);
  };

  const actions: BinderSheetActions = {
    open: openSheet,
    close: closeSheet,
    scan,
    make(name, pockets, from) {
      const ids = from ? collectionCards(cards, from).map((c) => c.id) : [];
      const b: Binder = {
        id: newBinderId(),
        name,
        pockets,
        slots: startingSlots(pockets, ids),
        createdAt: new Date().toISOString(),
        updatedAt: "",
      };
      closeSheet();
      choose(b.id);
      void save(b, ids.length ? `Made ${name} with ${plural(ids.length, "card")}` : `Made ${name}`);
    },
    importBinder(b) {
      closeSheet();
      choose(b.id);
      void save(b, `Imported ${b.name}`);
    },
    saveOptions(b) {
      closeSheet();
      void save(b, "Saved");
    },
    changeSlots(slots, message) {
      if (!binder) return;
      closeSheet();
      changeSlots(binder, slots, message);
    },
    deleteBinder() {
      if (!binder) return;
      closeSheet();
      choose(binders.find((b) => b.id !== binder.id)?.id ?? null);
      void remove(binder);
    },
    startMove(idx) {
      closeSheet();
      setMoving(idx);
    },
    async addToList(idx, s) {
      if (!binder) return;
      const id = await addToList(s);
      if (!id) return;
      closeSheet();
      void save(
        { ...binder, slots: withSlot(binder.slots, idx, { k: "c", id }) },
        `Added ${s.n} to your want list`,
      );
    },
  };

  const onPocket = (i: number) => {
    if (!binder) return;
    if (moving === null) {
      openSheet({ kind: infos[i] ? "pocket" : "pick", idx: i });
      return;
    }
    setMoving(null);
    onMove(moving, i);
  };

  /** Moves the card in pocket `from` to pocket `to`, swapping it with any card there. */
  const onMove = (from: number, to: number) => {
    if (!binder || from === to) return;
    const slots = swapSlots(binder.slots, from, to);
    changeSlots(binder, slots, slots[from] ? "Swapped" : "Moved");
  };

  const source = moving === null ? null : infos[moving];
  const pages = binder ? pageCount(binder) : 1;
  const clamped = Math.min(wantedPage, pages - 1);
  const page = clamped - (clamped % per);

  // The active binder already shows where edits are saved. Keep the full
  // instructions after its pages on phones, including in keyboard order.
  const notice = local ? (
    <Alert>
      {email
        ? `You're signed in as ${email}, which can't edit the shared binders, so binder changes save on this device. To send one to Ashton, open Binder options and tap Text it.`
        : "You're not signed in, so binder changes save on this device. To send one to Ashton, open Binder options and tap Text it."}{" "}
      <SignInLink signedIn={!!email} onClick={() => open({ panel: "account" })} />
    </Alert>
  ) : null;
  return (
    <section className={moving === null ? "view" : "view choosing-pocket"}>
      {desktop || !binder ? notice : null}
      {deviceOnly.length ? (
        <Alert>
          {deviceOnly.length === 1
            ? `${deviceOnly[0]?.name ?? "A binder"} is saved only on this device.`
            : `${deviceOnly.length} binders are saved only on this device.`}{" "}
          Move {deviceOnly.length === 1 ? "it" : "them"} to the shared binders?
          <div className="row-btns mt-2.5">
            <Button variant="default" size="sm" onClick={() => void moveDeviceBinders()}>
              Move to shared
            </Button>
            <Button size="sm" onClick={discardDeviceBinders}>
              Remove from this device
            </Button>
          </div>
        </Alert>
      ) : null}
      {!desktop && binder ? (
        moving === null ? (
          <div className="flex min-h-[max(46px,2.75rem)] items-center gap-2">
            <Select
              className="min-w-0 flex-1"
              aria-label="Current binder"
              value={binder.id}
              options={binders.map((b) => ({ label: b.name, value: b.id }))}
              onChange={choose}
            />
            <Button aria-label="New binder" size="icon-lg" onClick={() => openSheet({ kind: "new" })}>
              <PlusIcon />
            </Button>
            <Button size="sm" onClick={() => openSheet({ kind: "options" })}>
              Binder options
            </Button>
          </div>
        ) : (
          <div className="flex min-h-[max(46px,2.75rem)] items-center gap-2">
            <div className="min-w-0 flex-1" role="status">
              <b className="block truncate">Moving {source?.name ?? "card"}</b>
              <span className="block text-sm text-muted-foreground">Tap to move or swap.</span>
            </div>
            <Button size="sm" onClick={() => setMoving(null)}>
              Cancel move
            </Button>
          </div>
        )
      ) : (
        <Rail label="Binders">
          {binders.map((b) => {
            const filled = b.slots.filter(Boolean).length;
            return (
              <RailItem
                key={b.id}
                label={b.name}
                sub={`${filled} of ${b.slots.length} pockets`}
                progress={b.slots.length ? filled / b.slots.length : 0}
                pressed={b.id === binder?.id}
                onPick={() => choose(b.id)}
              />
            );
          })}
          <RailAction onClick={() => openSheet({ kind: "new" })}>
            <PlusIcon />
            New binder
          </RailAction>
        </Rail>
      )}
      {binder ? (
        <>
          <BinderHead
            moving={moving !== null}
            binder={binder}
            infos={infos}
            local={local}
            onScan={canScan ? scan : undefined}
            onOptions={desktop ? () => openSheet({ kind: "options" }) : undefined}
          />
          <BinderPages
            binder={binder}
            infos={infos}
            page={page}
            per={per}
            onZoom={mobile ? () => setZoomedOut(!zoomedOut) : undefined}
            moving={moving}
            onPage={setPage}
            onPocket={onPocket}
            onMove={onMove}
          />
          {moving !== null ? (
            <div className="move-tray" hidden={!desktop && pages <= per}>
              {desktop ? (
                <>
                  <div className="flex items-center gap-3">
                    {source?.img ? (
                      <span className="pick-img w-10 shrink-0">
                        <CardImage src={source.img} name={source.name} />
                      </span>
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <b className="block truncate">Moving {source?.name ?? "card"}</b>
                      <div className="text-sm text-muted-foreground">
                        Page {Math.floor(moving / binder.pockets) + 1} · Pocket{" "}
                        {(moving % binder.pockets) + 1}
                      </div>
                    </div>
                    <Button onClick={() => setMoving(null)}>Cancel</Button>
                  </div>
                  <div className="mt-2 text-sm">Choose an empty pocket to move or a card to swap.</div>
                </>
              ) : null}
              {pages > per ? (
                <Select
                  aria-label="Go to binder page"
                  className="mt-2 w-full"
                  value={page}
                  onChange={setPage}
                  options={Array.from({ length: Math.ceil(pages / per) }, (_, n) => ({
                    value: n * per,
                    label:
                      per === 1 ? `Page ${n + 1}` : `Pages ${n * per + 1}–${Math.min(pages, (n + 1) * per)}`,
                  }))}
                />
              ) : null}
            </div>
          ) : (
            <div className="binder-tools">
              <Button
                size="sm"
                onClick={() => {
                  const next = { ...binder, slots: [...binder.slots, ...emptySlots(binder.pockets)] };
                  setPage(pageCount(next) - 1);
                  void save(next, `Added page ${pageCount(next)}`);
                }}
              >
                <PlusIcon />
                Add a page
              </Button>
              <span className="hint m-0">
                {mouse
                  ? "Click an empty pocket to add a card. Drag a card to move or swap it, or click it for more."
                  : "Hold and drag a card to move or swap it. Pause at either screen edge to turn the page."}
              </span>
            </div>
          )}
          {!desktop && moving === null ? notice : null}
        </>
      ) : loaded ? (
        <Empty>
          <EmptyDescription>
            Lay out binder pages before you buy. Tap a pocket, pick a card from your list or any card that
            exists, and move things around until the page looks right.
          </EmptyDescription>
          <div className="row-btns mt-3 justify-center">
            <Button variant="default" onClick={() => openSheet({ kind: "new" })}>
              Make your first binder
            </Button>
            {canScan ? <Button onClick={scan}>Scan binder pages</Button> : null}
          </div>
        </Empty>
      ) : failed ? (
        <LoadError text="Couldn't load the binders. Check your connection and try again." onRetry={retry} />
      ) : (
        <SkeletonGrid className="ex-grid" count={4} />
      )}
      {sheet ? (
        <BinderSheet
          sheet={sheet}
          binder={binder}
          infos={infos}
          cards={cards}
          local={local}
          canScan={canScan}
          canAddToList={canWrite}
          actions={actions}
        />
      ) : null}
    </section>
  );
}

interface BinderHeadProps {
  moving: boolean;
  binder: Binder;
  infos: readonly (SlotInfo | null)[];
  local: boolean;
  onScan?: () => void;
  onOptions?: () => void;
}

function BinderHead({ moving, binder, infos, local, onScan, onOptions }: BinderHeadProps) {
  const filled = infos.flatMap((i) => (i ? [i] : []));
  const owned = filled.filter((i) => i.got).length;
  const priced = filled.filter((x) => !x.got && x.price != null).length;
  const cost = filled.reduce((sum, i) => sum + (i.got ? 0 : (i.price ?? 0)), 0);
  return (
    <div className="bhead">
      <div className="bsum">
        <span className="b-storage">{local ? "Edits on this device" : "Shared binder"}</span>
        <p className="m-0">
          <span>
            {filled.length} of {binder.slots.length} pockets filled ·{" "}
          </span>
          {owned} owned
          {priced ? ` · ${formatMoney(cost)} for ${priced} of ${filled.length - owned} wants` : ""}
        </p>
      </div>
      <div className="row-btns">
        {onScan ? (
          <Button size="sm" disabled={moving} onClick={onScan}>
            Scan pages
          </Button>
        ) : null}
        {onOptions ? (
          <Button size="sm" disabled={moving} onClick={onOptions}>
            Binder options
          </Button>
        ) : null}
      </div>
    </div>
  );
}
