import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 6;

// A point of the photo, in shares of its size, and where on the screen to put it.
type Anchor = { x: number; y: number; clientX: number; clientY: number };
type Pinch = { distance: number; zoom: number; x: number; y: number };

type PhotoZoomOptions = {
  // The photo inside the scrolling frame.
  photoRef: RefObject<SVGSVGElement | null>;
  // Whether one finger here drags something, so the frame must not scroll.
  isGrab: (clientX: number, clientY: number) => boolean;
  onPinchStart: () => void;
};

// Zooms a photo inside a frame that scrolls. One finger scrolls the frame the
// way the browser always does; two fingers zoom around the point between them.
export const usePhotoZoom = ({ photoRef, isGrab, onPinchStart }: PhotoZoomOptions) => {
  const frameRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<{ zoom: number; anchor: Anchor | null }>({ zoom: MIN_ZOOM, anchor: null });

  const zoomTo = useCallback((zoom: number, anchor: Anchor) => {
    setView({ zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)), anchor });
  }, []);

  // After the photo has its new size, scroll the anchor back under the fingers.
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const box = photoRef.current?.getBoundingClientRect();
    if (frame && box && view.anchor) {
      frame.scrollLeft += box.left + view.anchor.x * box.width - view.anchor.clientX;
      frame.scrollTop += box.top + view.anchor.y * box.height - view.anchor.clientY;
    }
  }, [photoRef, view]);

  // The listeners below are added once and read the newest values from here.
  const latest = useRef({ zoom: view.zoom, isGrab, onPinchStart });
  useLayoutEffect(() => {
    latest.current = { zoom: view.zoom, isGrab, onPinchStart };
  });

  // Not React's onTouch props: those are passive and cannot stop scrolling.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) {
      return undefined;
    }
    let pinch: Pinch | null = null;
    let grabbed = false;

    const between = (touches: TouchList) => {
      const [a, b] = [touches[0], touches[1]];
      return a && b
        ? {
            clientX: (a.clientX + b.clientX) / 2,
            clientY: (a.clientY + b.clientY) / 2,
            distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
          }
        : null;
    };

    const onStart = (event: TouchEvent) => {
      const fingers = between(event.touches);
      const box = photoRef.current?.getBoundingClientRect();
      const [first] = event.touches;
      if (fingers && box) {
        event.preventDefault();
        grabbed = false;
        pinch = {
          distance: fingers.distance,
          zoom: latest.current.zoom,
          x: (fingers.clientX - box.left) / box.width,
          y: (fingers.clientY - box.top) / box.height,
        };
        latest.current.onPinchStart();
      } else if (first && latest.current.isGrab(first.clientX, first.clientY)) {
        event.preventDefault();
        grabbed = true;
      }
    };
    const onMove = (event: TouchEvent) => {
      const fingers = between(event.touches);
      if (pinch && fingers) {
        event.preventDefault();
        zoomTo((pinch.zoom * fingers.distance) / pinch.distance, { ...fingers, x: pinch.x, y: pinch.y });
      } else if (grabbed) {
        event.preventDefault();
      }
    };
    const onEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) {
        pinch = null;
      }
      if (event.touches.length === 0) {
        grabbed = false;
      }
    };

    frame.addEventListener("touchstart", onStart, { passive: false });
    frame.addEventListener("touchmove", onMove, { passive: false });
    frame.addEventListener("touchend", onEnd);
    frame.addEventListener("touchcancel", onEnd);
    return () => {
      frame.removeEventListener("touchstart", onStart);
      frame.removeEventListener("touchmove", onMove);
      frame.removeEventListener("touchend", onEnd);
      frame.removeEventListener("touchcancel", onEnd);
    };
  }, [photoRef, zoomTo]);

  // Zooms by a factor and brings a point of the photo, by default the one in
  // the middle of the frame, to the middle.
  const zoomBy = (factor: number, point?: { x: number; y: number }) => {
    const frame = frameRef.current?.getBoundingClientRect();
    const box = photoRef.current?.getBoundingClientRect();
    if (!frame || !box) {
      return;
    }
    const clientX = frame.left + frame.width / 2;
    const clientY = frame.top + frame.height / 2;
    const middle = { x: (clientX - box.left) / box.width, y: (clientY - box.top) / box.height };
    zoomTo(view.zoom * factor, { ...(point ?? middle), clientX, clientY });
  };

  return { frameRef, zoom: view.zoom, zoomBy };
};
