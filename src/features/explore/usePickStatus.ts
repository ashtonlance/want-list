import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Doc } from "~/data/docs";
import { docKeys } from "~/data/keys";
import { useDocWrite } from "~/data/useDocs";
import { useToast } from "~/ui/Toast";
import { statusPatch, type PickCard, type PickStatus, type Feedback } from "./picks";

/** A signal belongs to this pick and its collection. It never updates the list. */
export function usePickStatus() {
  const { mutateAsync } = useDocWrite("discover");
  const { toast, toastUndo } = useToast();
  const qc = useQueryClient();
  return useCallback(
    async (p: PickCard, status: PickStatus, withUndo = false, signal?: Feedback) => {
      const feedback = signal ?? (status === "passed" ? "skip" : null);
      const stamp = new Date().toISOString();
      const message =
        status === "passed"
          ? "Passed on " + p.name
          : p.status === "passed"
            ? "Brought back " + p.name
            : feedback === "more"
              ? "More like " + p.name
              : "Preference cleared";
      try {
        await mutateAsync({
          kind: "merge",
          id: p.id,
          patch: { ...statusPatch(p, status), feedback, feedbackAt: stamp },
        });
      } catch {
        toast("Couldn't save that. Try again.");
        return;
      }
      if (!withUndo) {
        toast(message);
        return;
      }
      toastUndo(message, () => {
        const last = qc.getQueryData<Doc[]>(docKeys.discover)?.find((d) => d.id === p.id)?.data;
        if (last?.feedbackAt !== stamp || last.status !== status) {
          toast("This pick has changed.");
          return;
        }
        void mutateAsync({
          kind: "update",
          id: p.id,
          build: (data) =>
            data.feedbackAt === stamp && data.status === status
              ? { status: p.status, feedback: p.feedback ?? null, feedbackAt: p.feedbackAt ?? null }
              : null,
        }).then(
          (result) => toast(result ? "Undone" : "This pick has changed."),
          () => toast("Couldn't undo. Try again."),
        );
      });
    },
    [qc, mutateAsync, toast, toastUndo],
  );
}
