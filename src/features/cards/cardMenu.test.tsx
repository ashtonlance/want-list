import { afterEach, it, expect, vi } from "vitest";
import { fireEvent, render, cleanup } from "@testing-library/react";
import { cardMenu, menu } from "./cardMenu";
import { listMatches } from "../explore/onList";
import { testCard } from "./testCard";
afterEach(() => {
  window.dispatchEvent(new Event("pointerup"));
  menu.set(null);
  cleanup();
  vi.useRealTimers();
});
function setup() {
  vi.useFakeTimers();
  const tile = render(
    <article {...cardMenu({ saved: "row" })}>
      <button className="card-open">Open</button>
    </article>,
  ).getByRole("button");
  const touch = { pointerId: 1, clientX: 50, clientY: 50, isPrimary: true, pointerType: "touch", button: 0 };
  fireEvent.pointerDown(tile, touch);
  return { tile, touch };
}
it("holds without opening the detail underneath, then allows the next tap", () => {
  const { tile, touch } = setup();
  vi.advanceTimersByTime(510);
  expect(menu.get()?.target).toEqual({ saved: "row" });
  fireEvent.pointerUp(tile, touch);
  expect(fireEvent.click(tile, { detail: 1 })).toBe(false);
  fireEvent.pointerDown(tile, touch);
  expect(fireEvent.click(tile, { detail: 1 })).toBe(true);
});
it.each(["scroll", "pointerup", "pointercancel", "blur", "move"])("leaves %s alone", (event) => {
  const { tile, touch } = setup();
  if (event === "move") fireEvent.pointerMove(tile, { ...touch, clientY: 62 });
  else window.dispatchEvent(new Event(event));
  vi.advanceTimersByTime(510);
  expect(menu.get()).toBeNull();
});
it("keeps the actual ids for identical copies without confusing languages or finishes", () => {
  const c = testCard({ tcgProduct: 123 });
  const find = listMatches([
    c,
    { ...c, id: "second" },
    { ...c, id: "foil", variant: "Holo" },
    { ...c, id: "other", lang: "JP" },
  ]);
  expect(find({ ...c, pid: 123, jp: false }).map((x) => x.id)).toEqual(["c1", "second"]);
  expect(find({ ...c, pid: 123, jp: true }).map((x) => x.id)).toEqual(["other"]);
});
