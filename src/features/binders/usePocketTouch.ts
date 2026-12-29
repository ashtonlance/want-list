import { menu } from "../cards/cardMenu";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Binder } from "./types";

const HOLD_MS = 280;
const SLOP = 9;

interface Lifted {
  from: number;
  over: number | null;
  x: number;
  y: number;
}

/** Let an ordinary tap, swipe or scroll win until a finger rests on a filled pocket. */
export function usePocketTouch(binder: Binder, move: ((from: number, to: number) => void) | undefined) {
  const spread = useRef<HTMLDivElement>(null);
  const [lifted, setLifted] = useState<Lifted | null>(null);
  const drop = useEffectEvent((from: number, to: number) => move?.(from, to));
  const enabled = !!move;

  useEffect(() => {
    const root = spread.current;
    if (!root || !enabled) return;
    let start: Touch | undefined;
    let stationary = false;
    let timer: number | undefined;
    let from: number | null = null;

    function cancel() {
      window.clearTimeout(timer);
      start = undefined;
      from = null;
      setLifted(null);
    }

    const pocketAt = (el: Element | null) => {
      const pocket = el?.closest<HTMLElement>("[data-pocket]");
      return pocket && root.contains(pocket) ? Number(pocket.dataset.pocket) : null;
    };

    const begin = (e: TouchEvent) => {
      cancel();
      const finger = e.touches[0];
      const i = pocketAt(e.target instanceof Element ? e.target : null);
      if (!finger || e.touches.length !== 1 || i === null || !binder.slots[i]) return;
      start = finger;
      stationary = true;
      timer = window.setTimeout(() => {
        from = i;
        setLifted({ from: i, over: null, x: finger.clientX, y: finger.clientY });
      }, HOLD_MS);
    };

    const track = (e: TouchEvent) => {
      if (!start) return;
      const finger = e.touches[0];
      if (!finger || e.touches.length !== 1 || !e.cancelable) {
        cancel();
        return;
      }
      const { clientX: x, clientY: y } = finger;
      if (Math.hypot(x - start.clientX, y - start.clientY) > SLOP) stationary = false;
      if (from === null) {
        if (Math.hypot(x - start.clientX, y - start.clientY) > SLOP) cancel();
        return;
      }
      e.preventDefault();
      const over = pocketAt(document.elementFromPoint(x, y));
      setLifted({ from, over: over === from ? null : over, x, y });
    };

    const finish = (e: TouchEvent) => {
      const finger = e.changedTouches[0];
      if (from !== null && finger && !e.touches.length) {
        // Suppress the synthetic tap and tell the page swiper this gesture is taken.
        e.preventDefault();
        const to = pocketAt(document.elementFromPoint(finger.clientX, finger.clientY));
        if (to !== null && to !== from) drop(from, to);
        else if (to === from && stationary) {
          // A hold released in place is a menu. A dragged pocket is always a move.
          const slot = binder.slots[from];
          const tile = root.querySelector<HTMLElement>('[data-pocket="' + String(from) + '"]');
          if (tile && slot?.k === "c")
            menu.set({ target: { saved: slot.id }, tile, focus: tile, x: finger.clientX, y: finger.clientY });
        }
      }
      cancel();
    };

    // React's passive touchmove can't prevent scrolling once the card has lifted.
    root.addEventListener("touchstart", begin);
    root.addEventListener("touchmove", track, { passive: false });
    root.addEventListener("touchend", finish);
    root.addEventListener("touchcancel", cancel);
    window.addEventListener("blur", cancel);
    return () => {
      cancel();
      root.removeEventListener("touchstart", begin);
      root.removeEventListener("touchmove", track);
      root.removeEventListener("touchend", finish);
      root.removeEventListener("touchcancel", cancel);
      window.removeEventListener("blur", cancel);
    };
  }, [binder, enabled]);

  return { spread, lifted };
}
