import { it, expect } from "vitest";
import { initialState, scanReducer, type ScanCell, type ScanState } from "./session";
const blank: ScanCell = { state: "none", photo: "old", pick: null, m: { conf: "none", alts: [], hint: "" } };
const state: ScanState = {
  ...initialState(4),
  step: "review",
  photos: [true, false, false].map((skip) => ({ skip, file: new File([], "page"), rot: 0, corners: null })),
  pages: [
    [blank, blank, blank, blank],
    [blank, blank, blank, blank],
  ],
};
it("retries one page past a skipped photo, preserving explicit decisions even on cancel", () => {
  const confirmed = scanReducer({ ...state, fix: 4 }, { type: "choose", pick: null });
  const adjust = scanReducer(confirmed, { type: "adjust", page: 1 });
  expect(adjust.cur).toBe(2);
  const reading = scanReducer(adjust, { type: "reading", pages: 1 });
  expect(scanReducer(reading, { type: "stop" }).pages).toEqual(confirmed.pages);
  const result = scanReducer(reading, {
    type: "replace",
    cells: Array.from({ length: 4 }, () => ({ ...blank, photo: "new" })),
  });
  expect(result.pages[0]).toBe(confirmed.pages[0]);
  expect(result.pages[1]?.[0]).toMatchObject({ state: "empty", photo: "old", confirmed: true });
  expect(result.pages[1]?.[1]).toMatchObject({ state: "none", photo: "new" });
});
