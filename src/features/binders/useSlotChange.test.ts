import { renderHook } from "@testing-library/react";
import { it, expect, vi, beforeEach } from "vitest";
import { useSlotChange } from "./useSlotChange";
import { startingSlots, swapSlots } from "./slots";
import type { Binder } from "./types";
const toast = vi.hoisted(() => ({
  toast: vi.fn(),
  toastUndo: vi.fn<(message: string, undo: () => void) => void>(),
}));
vi.mock("~/ui/Toast", () => ({ useToast: () => toast }));
const binder: Binder = {
  name: "A",
  id: "a",
  pockets: 4,
  createdAt: "",
  updatedAt: "",
  slots: startingSlots(4, ["one", "two"]),
};
const moved = swapSlots(binder.slots, 0, 5);
beforeEach(() => {
  vi.clearAllMocks();
});
async function run(ok: false | "shared" | "device") {
  const save = vi.fn().mockResolvedValue(ok);
  const { result, rerender } = renderHook((b: Binder) => useSlotChange(save, [b], ok === "device"), {
    initialProps: binder,
  });
  result.current(binder, moved, "Moved");
  await Promise.resolve();
  return { save, rerender };
}
it("never offers Undo for a rejected layout edit", async () => {
  await run(false);
  expect(toast.toastUndo).not.toHaveBeenCalled();
});
it("restores only the original pockets on the current binder", async () => {
  const { save, rerender } = await run("shared");
  rerender({ ...binder, name: "B", slots: moved });
  toast.toastUndo.mock.calls[0]?.[1]();
  expect(save).toHaveBeenLastCalledWith({ ...binder, name: "B" }, "Undone");
});
it("does not undo a newer layout change", async () => {
  const { save, rerender } = await run("shared");
  rerender({ ...binder, slots: swapSlots(moved, 1, 2) });
  toast.toastUndo.mock.calls[0]?.[1]();
  expect(save).toHaveBeenCalledTimes(1);
  expect(toast.toast).toHaveBeenCalledOnce();
});
it("names a device-only fallback on the Undo action", async () => {
  await run("device");
  expect(toast.toastUndo.mock.calls[0]?.[0]).toContain("On this device");
});
