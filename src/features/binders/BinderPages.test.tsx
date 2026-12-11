import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { BinderPages } from "./BinderPages";
import { startingSlots } from "./slots";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  Reflect.deleteProperty(document, "elementFromPoint");
});

function setup() {
  vi.useFakeTimers();
  const onMove = vi.fn();
  const onPage = vi.fn();
  const { getByRole } = render(
    <BinderPages
      binder={{
        id: "a",
        name: "Test",
        pockets: 4,
        slots: startingSlots(4, ["a"]),
        createdAt: "",
        updatedAt: "",
      }}
      infos={[{ name: "Card", img: null, sub: "", got: false, price: null, web: null }]}
      page={0}
      per={1}
      moving={null}
      onPage={onPage}
      onPocket={vi.fn()}
      onMove={onMove}
    />,
  );
  const card = getByRole("button", { name: "Card, wanted" });
  const target = getByRole("button", { name: /Empty pocket 2/ });
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => target });
  const start = { clientX: 200, clientY: 100 };
  const end = { clientX: 60, clientY: 100 };
  fireEvent.touchStart(card, { touches: [start] });
  const hold = () =>
    act(() => {
      vi.advanceTimersByTime(350);
    });
  const move = () => fireEvent.touchMove(card, { touches: [end] });
  const release = () => fireEvent.touchEnd(card, { touches: [], changedTouches: [end] });
  return { card, target, hold, move, release, onMove, onPage };
}

it("drops a held card on another pocket without turning the page", () => {
  const { target, hold, move, release, onMove, onPage } = setup();
  hold();
  move();
  expect(target.classList.contains("drop")).toBe(true);
  release();
  expect(onMove).toHaveBeenCalledExactlyOnceWith(0, 1);
  expect(onPage).not.toHaveBeenCalled();
});

it("still turns the page on a swipe that begins before the hold", () => {
  const { move, hold, release, onMove, onPage } = setup();
  move();
  hold();
  release();
  expect(onMove).not.toHaveBeenCalled();
  expect(onPage).toHaveBeenCalledWith(1);
});

it("puts the lifted card back on touch cancellation", () => {
  const { card, hold, onMove } = setup();
  hold();
  expect(card.classList.contains("dragging")).toBe(true);
  fireEvent.touchCancel(card);
  expect(card.classList.contains("dragging")).toBe(false);
  expect(onMove).not.toHaveBeenCalled();
});

it("turns after a pause at the edge without moving the card on its own", () => {
  const { card, hold, onPage, onMove } = setup();
  hold();
  fireEvent.touchMove(card, { touches: [{ clientX: window.innerWidth - 5, clientY: 100 }] });
  act(() => {
    vi.advanceTimersByTime(400);
  });
  expect(onPage).not.toHaveBeenCalled();
  act(() => {
    vi.advanceTimersByTime(250);
  });
  expect(onPage).toHaveBeenCalledExactlyOnceWith(1);
  expect(onMove).not.toHaveBeenCalled();
});

it("cancels a pending turn when the finger leaves the edge", () => {
  const { card, hold, onPage, move } = setup();
  hold();
  fireEvent.touchMove(card, { touches: [{ clientX: window.innerWidth - 5, clientY: 100 }] });
  move();
  act(() => {
    vi.advanceTimersByTime(800);
  });
  expect(onPage).not.toHaveBeenCalled();
});
