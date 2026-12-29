import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

// Swipes from the screen's edge are the phone's own "back" and "forward".
const EDGE_PX = 32;
// How far a finger moves before it counts as a swipe or a scroll.
const SLOP_PX = 8;
const MIN_SWIPE_PX = 64;
// With nothing on that side the element gives way only a little.
const RESISTANCE = 0.2;

type Swipe = { x: number; y: number; dx: number; active: boolean };
export type SwipeMoves = { previous?: (() => void) | undefined; next?: (() => void) | undefined };

// One finger sideways over the element moves to the previous or next thing.
// The element's --swipe-x follows the finger; its CSS decides what moves.
export const useSwipe = <T extends HTMLElement>(moves: SwipeMoves): RefObject<T | null> => {
  const ref = useRef<T>(null);
  const latest = useRef(moves);
  useLayoutEffect(() => {
    latest.current = moves;
  });

  // Not React's onTouch props: those are passive and cannot stop scrolling.
  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return undefined;
    }
    let swipe: Swipe | null = null;
    const moveFor = (dx: number) => (dx > 0 ? latest.current.previous : latest.current.next);

    const reset = () => {
      swipe = null;
      delete element.dataset.swiping;
      element.style.removeProperty("--swipe-x");
    };
    const onStart = (event: TouchEvent) => {
      reset();
      const [touch] = event.touches;
      // On a page zoomed in with two fingers, one finger moves around.
      const zoomed = (window.visualViewport?.scale ?? 1) > 1.01;
      if (!touch || event.touches.length > 1 || zoomed) {
        return;
      }
      if (touch.clientX < EDGE_PX || touch.clientX > window.innerWidth - EDGE_PX) {
        return;
      }
      swipe = { x: touch.clientX, y: touch.clientY, dx: 0, active: false };
    };
    const onMove = (event: TouchEvent) => {
      const [touch] = event.touches;
      if (!swipe || !touch) {
        return;
      }
      const dx = touch.clientX - swipe.x;
      const dy = touch.clientY - swipe.y;
      if (!swipe.active) {
        if (Math.hypot(dx, dy) < SLOP_PX) {
          return;
        }
        // Up or down, or the browser is scrolling already: not a swipe.
        if (Math.abs(dx) <= Math.abs(dy) || !event.cancelable) {
          swipe = null;
          return;
        }
        swipe.active = true;
        element.dataset.swiping = "true";
      }
      event.preventDefault();
      swipe.dx = dx;
      element.style.setProperty("--swipe-x", `${moveFor(dx) ? dx : dx * RESISTANCE}px`);
    };
    const onEnd = (event: TouchEvent) => {
      const ended = swipe;
      reset();
      if (!ended?.active) {
        return;
      }
      // No click follows, which would open what was swiped.
      event.preventDefault();
      if (Math.abs(ended.dx) >= MIN_SWIPE_PX) {
        moveFor(ended.dx)?.();
      }
    };

    element.addEventListener("touchstart", onStart, { passive: true });
    element.addEventListener("touchmove", onMove, { passive: false });
    element.addEventListener("touchend", onEnd, { passive: false });
    element.addEventListener("touchcancel", reset);
    return () => {
      element.removeEventListener("touchstart", onStart);
      element.removeEventListener("touchmove", onMove);
      element.removeEventListener("touchend", onEnd);
      element.removeEventListener("touchcancel", reset);
    };
  }, []);

  return ref;
};
