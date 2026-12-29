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
  const before = window.getSelection()?.toString();
  const events = new AbortController();
  const options = { capture: true, signal: events.signal };
  const cancel = () => {
    clearTimeout(timer);
    events.abort();
  };
  const timer = window.setTimeout(() => {
    cancel();
    if (!tile.isConnected) return;
    // iOS can extend a selection outside the touched element. Only clear a
    // new range from this gesture, never an unrelated selection elsewhere.
    const clearSelection = () => {
      const selection = window.getSelection();
      if (
        selection &&
        !selection.isCollapsed &&
        selection.toString() !== before &&
        selection.rangeCount &&
        selection.getRangeAt(0).intersectsNode(tile)
      )
        selection.removeAllRanges();
    };
    clearSelection();
    menu.set(anchor);
    const guard = new AbortController();
    const stop = () => guard.abort();
    const config = { capture: true, signal: guard.signal };
    window.addEventListener(
      "click",
      (e) => {
        if (e.detail) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
        stop();
      },
      config,
    );
    window.addEventListener("pointerdown", stop, config);
    document.addEventListener("selectionchange", clearSelection, config);
    window.addEventListener("pointercancel", stop, config);
    window.addEventListener(
      "pointerup",
      () => {
        document.removeEventListener("selectionchange", clearSelection, true);
        window.setTimeout(stop, 700);
      },
      config,
    );
    window.setTimeout(stop, 10000);
  }, 480);
  window.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId === pointer && Math.hypot(e.clientX - x, e.clientY - y) > 10) cancel();
    },
    options,
  );
  for (const event of ["pointerup", "pointercancel", "pointerdown", "scroll", "blur", "dragstart"])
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
