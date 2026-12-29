import { useCallback, useLayoutEffect, useRef } from "react";
import { useToast } from "~/ui/Toast";
import type { Slots } from "./slots";
import type { Binder } from "./types";
import type { BindersApi } from "./useBinders";

/** Only undo a saved edit, while its result is still the current layout. */
export function useSlotChange(save: BindersApi["save"], binders: readonly Binder[], local: boolean) {
  const { toast, toastUndo } = useToast();
  const latest = useRef({ binders, save, local });
  useLayoutEffect(() => {
    latest.current = { binders, save, local };
  }, [binders, save, local]);
  return useCallback(
    (b: Binder, slots: Slots, message: string) => {
      void save({ ...b, slots }).then((ok) => {
        if (!ok) return;
        toastUndo(message + (ok === "device" ? " · On this device" : " · Shared binder"), () => {
          const now = latest.current.binders.find((x) => x.id === b.id);
          if (
            latest.current.local !== (ok === "device") ||
            now?.pockets !== b.pockets ||
            JSON.stringify(now.slots) !== JSON.stringify(slots)
          ) {
            toast("The layout has changed. Your newer edits were kept.");
            return;
          }
          void latest.current.save({ ...now, slots: b.slots }, "Undone");
        });
      });
    },
    [save, toastUndo, toast],
  );
}
