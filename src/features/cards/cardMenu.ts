import type { HTMLAttributes } from "react";
import { createStore } from "~/lib/store";
import type { PickCard } from "../explore/picks";
import type { LiveCard } from "../explore/tcgdex";

export type MenuTarget =
  { saved: string } | { live: LiveCard } | { pick: PickCard } | { preview: string; name: string };
export interface CardAnchor {
  tile: HTMLElement;
  target: MenuTarget;
  x: number;
  y: number;
  focus: HTMLElement | null;
}
export const menu = createStore<CardAnchor | null>(null);

// Only the pending gesture installs listeners. Releasing over a newly opened
// action must not activate it, even on browsers that synthesize a mouse click.
function hold(anchor: CardAnchor, pointer: number) {
  const { tile, x, y } = anchor;
  const selection = window.getSelection();
  const before = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
  const grid = tile.closest(".list.grid") ?? tile;
  const guard = new AbortController();
  const config = { capture: true, signal: guard.signal };
  const stop = () => guard.abort();

  // iOS may start a range on the grid or the newly mounted backdrop, then
  // publish it *after* pointerup/pointercancel. Don't cancel touch or scroll.
  const preventNative = (event: Event) => {
    const el = event.target;
    if (el instanceof Element && (grid.contains(el) || el.matches("[data-card-backdrop]")))
      event.preventDefault();
  };
  const clearSelection = () => {
    const current = window.getSelection();
    if (!current?.rangeCount || current.isCollapsed) return;
    const range = current.getRangeAt(0);
    if (
      before &&
      range.compareBoundaryPoints(Range.START_TO_START, before) === 0 &&
      range.compareBoundaryPoints(Range.END_TO_END, before) === 0
    )
      return;
    const backdrop = document.querySelector("[data-card-backdrop]");
    if (range.intersectsNode(grid) || (backdrop && range.intersectsNode(backdrop))) current.removeAllRanges();
  };
  document.addEventListener("selectstart", preventNative, config);
  document.addEventListener("contextmenu", preventNative, config);
  document.addEventListener("selectionchange", clearSelection, config);
  window.addEventListener("pointerdown", stop, config);
  window.addEventListener("blur", stop, { signal: guard.signal });
  window.addEventListener("keydown", stop, config);
  const events = new AbortController();
  const options = { capture: true, signal: events.signal };
  const cancel = () => {
    clearTimeout(timer);
    events.abort();
    stop();
  };
  const timer = window.setTimeout(() => {
    events.abort();
    if (!tile.isConnected) {
      stop();
      return;
    }
    clearSelection();
    menu.set(anchor);
    const release = () => {
      clearSelection();
      window.setTimeout(stop, 700);
    };
    window.addEventListener(
      "click",
      (e) => {
        if (e.detail) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      { ...config, once: true },
    );
    window.addEventListener("pointercancel", release, config);
    window.addEventListener("pointerup", release, config);
    window.setTimeout(stop, 10000);
  }, 480);
  window.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId === pointer && Math.hypot(e.clientX - x, e.clientY - y) > 10) cancel();
    },
    options,
  );
  window.addEventListener("blur", cancel, { signal: events.signal });
  for (const event of ["pointerup", "pointercancel", "pointerdown", "scroll", "dragstart"])
    window.addEventListener(event, cancel, options);
}
export function cardMenu(
  target: MenuTarget | undefined,
): HTMLAttributes<HTMLElement> & { "data-card-menu"?: string } {
  if (!target) return {};
  const source = target;
  function anchor(tile: HTMLElement, x: number, y: number): CardAnchor {
    return { target: source, tile, x, y, focus: tile.querySelector(".card-open,button") ?? tile };
  }
  return {
    "data-card-menu": "",
    onPointerDown: (e) => {
      if (e.pointerType === "mouse" || !e.isPrimary || e.button !== 0) return;
      const button = (e.target as Element).closest("button,a,input");
      if (button && !button.matches(".card-open,.photo-open,.pocket")) return;
      hold(anchor(e.currentTarget, e.clientX, e.clientY), e.pointerId);
    },
    onContextMenu: (e) => {
      e.preventDefault();
      if ("pointerType" in e.nativeEvent && e.nativeEvent.pointerType === "touch") return;
      if (!menu.get()) menu.set(anchor(e.currentTarget, e.clientX, e.clientY));
    },
    onKeyDown: (e) => {
      if (e.key !== "ContextMenu" && !(e.shiftKey && e.key === "F10")) return;
      e.preventDefault();
      const r = e.currentTarget.getBoundingClientRect();
      menu.set(anchor(e.currentTarget, r.left + r.width / 2, r.top + r.height / 2));
    },
  };
}
