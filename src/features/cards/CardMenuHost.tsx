import { PrintingNotice } from "~/features/cards/PrintingNotice";
import { Related } from "../explore/Related";
import { Images, Check, FolderInput, Trash2, BadgeDollarSign, Plus, X, Info } from "lucide-react";
import { Popover } from "radix-ui";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "~/components/ui/button";
import { useOverlayNav } from "~/app/overlayNav";
import { useStore } from "~/lib/store";
import { useAuth } from "../auth/AuthProvider";
import { listMatches } from "../explore/onList";
import { WILDCARDS } from "../explore/picks";
import { PickFeedback } from "../explore/PickFeedback";
import { useQuickAddTo } from "../explore/quickAdd";
import { gemIdentity } from "../explore/gems/prices";
import { GemPrices } from "../explore/gems/GemPrices";
import { useCards, useCardWrites } from "./api";
import { menu, type CardAnchor } from "./cardMenu";
import { useAddCards } from "./create";
import { isGot } from "./pricing";
import { ownedBadge, ownedOf } from "./owned";
import { TagPicker } from "./TagPicker";
import { quickShopLinks } from "./links";

export function CardMenuHost() {
  const anchor = useStore(menu);
  return anchor ? <Actions anchor={anchor} /> : null;
}
const close = () => menu.set(null);
function Row({ children, run, danger = false }: { children: ReactNode; run: () => void; danger?: boolean }) {
  return (
    <Button
      variant="ghost"
      className={"w-full justify-start gap-3 px-3 " + (danger ? "text-destructive" : "")}
      onClick={run}
    >
      {children}
    </Button>
  );
}
function Actions({ anchor }: { anchor: CardAnchor }) {
  const { target, tile, x, y } = anchor;
  const { canWrite } = useAuth();
  const { open } = useOverlayNav();
  const { cards, loaded } = useCards();
  const { save, remove } = useCardWrites();
  const { fromLive, fromPick } = useAddCards();
  const destination = useQuickAddTo();

  const [view, set] = useState<"actions" | "tags" | "remove" | "price" | "similar">("actions");
  const [chosen, choose] = useState<string>();
  const p = "pick" in target ? target.pick : undefined;
  const live = "live" in target ? target.live : p?.gemCard;
  const printing = live ?? (p ? { ...p, pid: p.tcgProduct, jp: p.lang === "JP" } : undefined);
  const matches = printing
    ? listMatches(cards)(printing)
    : cards.filter((c) => "saved" in target && c.id === target.saved);
  const card = chosen ? matches.find((c) => c.id === chosen) : matches.length === 1 ? matches[0] : undefined;
  const name = card?.name ?? printing?.name ?? ("preview" in target ? target.name : "");
  const coll = p ? (p.coll === WILDCARDS ? "" : p.coll) : destination;
  const gem = live?.gem ? live : card?.lang === "CN" ? card : null;
  const price = gem ? !!gemIdentity(gem) : !!(printing?.pid ?? printing?.number);
  const details = () => {
    close();
    open(
      card
        ? { card: card.id }
        : p
          ? { pick: p.id }
          : { live: live?.id ?? ("preview" in target ? target.preview : "") },
    );
  };
  useEffect(() => {
    if (!name || (chosen && !card)) {
      close();
      return;
    }
    const dismiss = () => close();
    window.addEventListener("popstate", dismiss);
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss);
    return () => {
      window.removeEventListener("popstate", dismiss);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss);
    };
  }, [name, card, chosen]);
  const add = (status: "want" | "got") => {
    close();
    if (p) void fromPick(p, status, coll);
    else if (live) void fromLive(live, status, coll);
  };
  const seed = card ?? live ?? p;
  const select = matches.length > 1 && !chosen;
  return (
    <Popover.Root
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Popover.Anchor virtualRef={{ current: { getBoundingClientRect: () => new DOMRect(x, y, 0, 0) } }} />
      <Popover.Portal>
        <div>
          {/* WebKit can re-hit-test under a stationary finger after the portal mounts. */}
          <div
            data-card-backdrop=""
            className="fixed inset-0 z-[79] bg-black/15"
            aria-hidden
            onContextMenu={(e) => e.preventDefault()}
            onClick={close}
          />
          <Popover.Content
            aria-label={name + " actions"}
            className="z-[80] max-h-[min(80dvh,var(--radix-popover-content-available-height))] w-[min(18rem,calc(100vw-24px))] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-2 text-foreground shadow-xl"
            collisionPadding={12}
            sideOffset={8}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              if (tile.isConnected) anchor.focus?.focus({ preventScroll: true });
            }}
            onKeyDown={(e) => {
              if (e.key !== "Escape") e.stopPropagation();
            }}
          >
            <div className="flex items-center justify-between gap-1 border-b border-border pb-1 pl-3">
              <div className="min-w-0">
                <b className="block truncate">{name}</b>
                <span className="block text-xs text-muted-foreground">
                  {select
                    ? "Choose a saved copy"
                    : [
                        card?.lang ?? p?.lang ?? (live ? (live.gem ? "CN" : live.jp ? "JP" : "EN") : ""),
                        card?.number || printing?.number
                          ? "#" + (card?.number ?? printing?.number ?? "")
                          : "",
                        card?.variant || live?.gem?.finish || card?.set || printing?.set,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                </span>
              </div>
              <Button variant="ghost" size="icon-lg" aria-label="Close actions" onClick={close}>
                <X />
              </Button>
            </div>
            {select ? (
              matches.map((c, i) => (
                <Button
                  key={c.id}
                  variant="ghost"
                  className="w-full justify-start text-left whitespace-normal"
                  onClick={() => choose(c.id)}
                >
                  {i + 1}. {isGot(c) ? ownedBadge(ownedOf(c)) : "Wanted"} ·{" "}
                  {[c.variant, ...c.collections, c.note, c.addedAt].filter(Boolean).join(" · ")}
                </Button>
              ))
            ) : view === "tags" && card && canWrite ? (
              <div className="p-2">
                <TagPicker card={card} cards={cards} />
                <Button className="mt-2 w-full" onClick={close}>
                  Done
                </Button>
              </div>
            ) : view === "similar" && seed ? (
              <Related seed={seed} menuClose={close} />
            ) : view === "price" && gem ? (
              <GemPrices card={gem} />
            ) : view === "remove" && card && canWrite ? (
              <div className="p-2">
                <p className="mb-3 text-sm">
                  Remove {card.name}
                  {isGot(card) && ownedOf(card).qty > 1
                    ? " (all " + String(ownedOf(card).qty) + " copies)"
                    : ""}{" "}
                  from My list and all its collections? Binder pockets will show a removed card.
                </p>
                <div className="flex gap-2">
                  <Button onClick={close}>Keep</Button>
                  <Button
                    variant="destructive"
                    onClick={() => {
                      close();
                      void remove(card);
                    }}
                  >
                    Yes, remove
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {canWrite && card ? (
                  <>
                    {isGot(card) ? (
                      <Row run={details}>
                        <Check />
                        {ownedBadge(ownedOf(card))}
                      </Row>
                    ) : (
                      <Row
                        run={() => {
                          close();
                          void save(card, { status: "got" }, "Marked as got");
                        }}
                      >
                        <Check />
                        Got it
                      </Row>
                    )}
                    <Row run={() => set("tags")}>
                      <FolderInput />
                      Change collection
                    </Row>
                  </>
                ) : null}
                {canWrite &&
                loaded &&
                !card &&
                printing &&
                !(p && (p.status === "added" || p.status === "owned")) ? (
                  <>
                    <button
                      className="block min-h-11 w-full truncate rounded-lg border-0 bg-secondary px-3 text-left text-sm font-semibold"
                      onClick={details}
                    >
                      Add to {coll || "My list"} · Change
                    </button>
                    {seed ? <PrintingNotice cards={cards} candidate={seed} collection={coll} /> : null}
                    <Row run={() => add("want")}>
                      <Plus />
                      Want it
                    </Row>
                    <Row run={() => add("got")}>
                      <Check />
                      Got it
                    </Row>
                  </>
                ) : null}
                {card || printing ? (
                  <Row run={() => set("similar")}>
                    <Images />
                    Find similar
                  </Row>
                ) : null}
                {price && printing ? (
                  gem ? (
                    <Row run={() => set("price")}>
                      <BadgeDollarSign />
                      Check price
                    </Row>
                  ) : (
                    <Button asChild variant="ghost" className="w-full justify-start gap-3 px-3">
                      <a
                        href={quickShopLinks(printing)[0]?.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={close}
                      >
                        <BadgeDollarSign />
                        Check price<span className="text-xs text-muted-foreground">TCGplayer ↗</span>
                      </a>
                    </Button>
                  )
                ) : null}
                {canWrite && !card && p && (p.status === "new" || p.status === "passed") ? (
                  <PickFeedback pick={p} done={close} />
                ) : null}
                {canWrite && card ? (
                  <Row danger run={() => set("remove")}>
                    <Trash2 />
                    Remove from list
                  </Row>
                ) : null}
                {!canWrite || (!printing && !card) ? (
                  <Row run={details}>
                    <Info />
                    View details
                  </Row>
                ) : null}
              </>
            )}
          </Popover.Content>
        </div>
      </Popover.Portal>
    </Popover.Root>
  );
}
