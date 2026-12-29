import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { Card, CardData } from "~/features/cards/types";
import type { Binder } from "~/features/binders/types";
import { initialState, type ScanCell } from "./session";
import { useSaveScan } from "./save";
const api = vi.hoisted(() => ({
  cards: [] as Card[],
  binders: [] as Binder[],
  toast: vi.fn(),
  create: vi.fn(),
  save: vi.fn().mockResolvedValue(true),
}));
vi.mock("~/features/cards/api", async (orig) => ({
  ...(await orig<typeof import("~/features/cards/api")>()),
  useCardWrites: () => api,
  useCards: () => api,
}));
vi.mock("~/features/binders/useBinders", () => ({ useBinders: () => api }));
vi.mock("~/ui/Toast", () => ({ useToast: () => api }));
function cell(pid: number): ScanCell {
  return {
    photo: "",
    state: "sure",
    m: { alts: [], conf: "high", hint: "" },
    pick: {
      pid,
      name: "Eevee",
      set: "Demo",
      sq: "eevee",
      no: "1",
      nno: "1",
      rarity: "Rare",
      jp: false,
      date: "",
      market: null,
      mine: null,
    },
  };
}
it("retries only the missing product and preserves every pocket including repeated copies", async () => {
  const s = { ...initialState(4), pages: [[cell(1), cell(2), cell(1), cell(3)]] };
  let fail = true;
  api.create.mockImplementation((id: string, data: CardData) => {
    if (data.tcgProduct === 2 && fail) return false;
    api.cards.push({ ...data, id, tcg: null });
    return true;
  });
  const { result, rerender } = renderHook(() => useSaveScan());
  expect(await result.current(s, vi.fn())).toBe(false);
  expect(api.toast).toHaveBeenCalledWith(expect.stringContaining("p1 #2"));
  expect(api.save).not.toHaveBeenCalled();
  fail = false;
  rerender();
  expect(await result.current(s, vi.fn())).toBe(true);
  expect(api.create).toHaveBeenCalledTimes(4);
  expect(new Set(api.cards.map((c) => c.id)).size).toBe(3);
  expect(api.save).toHaveBeenCalledWith(
    expect.objectContaining({
      slots: [1, 2, 1, 3].map((pid) => ({ k: "c", id: api.cards.find((c) => c.tcgProduct === pid)?.id })),
    }),
  );
});
