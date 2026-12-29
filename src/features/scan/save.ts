/* Saving a reviewed scan: every matched card becomes owned on the list, then the pages go into a binder. */
import { useCallback } from "react";
import { prefs } from "~/app/prefs";
import { newBinderId } from "~/features/binders/parse";
import { setBinderPage } from "~/features/binders/state";
import type { Binder, Slot } from "~/features/binders/types";
import { useBinders } from "~/features/binders/useBinders";
import { useCardWrites, useCards } from "~/features/cards/api";
import { marketAsk, newCard, printingId, findOnList } from "~/features/cards/create";
import { tcgProductUrl } from "~/features/cards/links";
import { isGot } from "~/features/cards/pricing";
import { cleanName, plural, today } from "~/lib/format";
import { useToast } from "~/ui/Toast";
import type { Entry } from "./engine/match";
import { DEFAULT_NAME, willSave, type ScanState } from "./session";

/** Appending whole pages: a partly filled last page is padded so the first scanned page starts a new one. */
function padToPage(slots: readonly (Slot | null)[], pockets: number): (Slot | null)[] {
  const gap = (pockets - (slots.length % pockets)) % pockets;
  return [...slots, ...new Array<null>(gap).fill(null)];
}

export function useSaveScan() {
  const { cards } = useCards();
  const { save, create } = useCardWrites();
  const binders = useBinders();
  const { toast } = useToast();

  /**
   * Saves the scan, calling `onCard` after each pocket. Resolves false if the binder couldn't be saved
   * (useBinders has said so); the cards are owned either way, so trying again doesn't add them twice.
   */
  return useCallback(
    async (s: ScanState, onCard: () => void): Promise<boolean> => {
      if (s.pages.flat().some((c) => c.state === "check" || c.state === "none")) return false;
      // A printing that shows up in several pockets is marked or added once.
      const done = new Map<number, string>();
      // Two different products on this page can share a name, set and collector number.
      const reserved = cards.map(({ id }) => ({ id }));
      const existing = binders.binders.find((b) => b.id === s.dest);
      if (s.dest !== "new" && existing?.pockets !== s.pockets) {
        toast("The destination changed. Choose a matching binder.");
        return false;
      }

      /** The list card for a printing: found and marked owned, or added as owned. */
      async function own(e: Entry): Promise<string> {
        const known = done.get(e.pid);
        if (known) return known;
        const id = printingId(reserved, [e.name, e.set, e.no].join(" "), e.pid);
        const c = findOnList(cards, { ...e, number: e.no });
        if (c) {
          if (!isGot(c) && !(await save(c, { status: "got" }, undefined, true))) throw new Error("save");
          done.set(e.pid, c.id);
          return c.id;
        }
        const ok = await create(
          id,
          newCard({
            name: e.name,
            number: e.no,
            variant: e.rarity ?? "",
            set: e.set,
            lang: e.jp ? "JP" : "EN",
            ask: marketAsk(e.market, s.asOf),
            listing: { url: tcgProductUrl(e.pid), site: "TCGplayer", addedAt: today() },
            status: "got",
            tcgProduct: e.pid,
          }),
        );
        if (!ok) throw new Error("create");
        reserved.push({ id });
        done.set(e.pid, id);
        return id;
      }

      const slots: (Slot | null)[] = [];
      const failed: number[] = [];
      for (const c of s.pages.flat()) {
        if (!willSave(c)) {
          slots.push(null);
          continue;
        }
        try {
          slots.push({ k: "c", id: await own(c.pick) });
        } catch {
          failed.push(slots.length);
          slots.push(null);
        }
        onCard();
      }

      if (failed.length) {
        const labels = failed
          .map((j) => `p${Math.floor(j / s.pockets) + 1} #${(j % s.pockets) + 1}`)
          .join(", ");
        toast(`Couldn’t save ${labels}. Your pages are still here. Retry to finish.`);
        return false;
      }
      const kept = existing ? padToPage(existing.slots, existing.pockets) : [];
      const b: Binder = existing
        ? { ...existing, slots: [...kept, ...slots] }
        : {
            id: newBinderId(),
            name: cleanName(s.name) || DEFAULT_NAME,
            pockets: s.pockets,
            slots,
            createdAt: new Date().toISOString(),
            updatedAt: "",
          };
      const scope = await binders.save(b);
      if (!scope) return false;
      prefs.binder.set(b.id);
      setBinderPage(b.id, kept.length / b.pockets);
      const n = slots.filter(Boolean).length;
      toast(`Saved ${plural(n, "card")} to ${b.name}${scope === "device" ? " on this device" : ""}.`);
      return true;
    },
    [cards, save, create, binders, toast],
  );
}
