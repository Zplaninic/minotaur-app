import { holdRole, holdsProblems, MAX_ROUTE_HOLDS, type HoldRole, type RouteHold } from "@repo/shared";
import {
  addHold,
  moveHold,
  nextHoldRole,
  removeHold,
  resizeHold,
  scaleHold,
  setHoldRole,
  toErrorCode,
  toPhotoPoint,
  type PhotoSize,
} from "@repo/shared/client";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useSaveRouteHolds } from "../../api/routes";
import { Button } from "../../components/Button";
import { formatPercent } from "../../lib/format";
import { holdRoleKey, useMessages } from "../../lib/messages";
import { useAutosave } from "../../lib/useAutosave";
import { useNarrowScreen } from "../../lib/useNarrowScreen";
import styles from "./HoldEditor.module.css";
import { holdAt, isOnHandle } from "./holdTouch";
import { RoutePhoto } from "./RoutePhoto";
import { RouteSetupProblems } from "./RouteSetupProblems";
import { MAX_ZOOM, MIN_ZOOM, usePhotoZoom } from "./usePhotoZoom";

type HoldEditorProps = {
  routeId: string;
  src: string;
  size: PhotoSize;
  holds: readonly RouteHold[];
  label: string;
  onDone: () => void;
};

// dx, dy: how far from the hold's center, or from the edge a resize moves, it
// was grabbed. before: the holds when the drag began.
// wasChosen: the hold was already chosen, so a click without a drag cycles its role.
type Drag = {
  index: number;
  mode: "move" | "resize";
  pointerId: number;
  dx: number;
  dy: number;
  before: RouteHold[];
  wasChosen: boolean;
  // Where the pointer went down, in screen pixels, and whether it has since
  // moved far enough to count as a drag rather than a wobbly click.
  startX: number;
  startY: number;
  moved: boolean;
};

// A finger that is down but has not dragged: a tap if it lifts where it landed.
type Tap = { pointerId: number; clientX: number; clientY: number };

// How far one arrow key press moves a hold, and how much +/- grows or shrinks it.
const KEY_STEP = 0.005;
const SCALE_STEP = 1.15;
// How long the holds stay unchanged before they are saved.
const SAVE_DELAY_MS = 1000;
const MAX_UNDO = 50;
// How far a pointer may wander during a click before it counts as a drag.
const CLICK_SLOP_PX = 4;
const TOUCH_SLOP_PX = 10;
const ZOOM_STEP = 1.6;
// Resize handle size, as a share of the photo's long side.
const HANDLE_RADIUS = 0.009;
const HANDLE_GRAB_RADIUS = 0.02;
// On a phone the whole photo is small, so the handle is bigger and sits clear of the hold.
const NARROW_HANDLE_RADIUS = 0.016;
const NARROW_HANDLE_GAP = 0.03;

const isTouch = (event: PointerEvent): boolean => event.pointerType === "touch" || event.pointerType === "pen";

// Click the photo to add a hold, drag a hold to move it, drag its handle to
// resize it. By touch a tap adds or chooses a hold, only the chosen hold can be
// dragged, one finger scrolls and two fingers zoom. The chosen hold's role is set with the buttons or Enter. Changes
// save on their own; Done saves what is left and closes the editor, once the
// route has its start and finish holds.
export const HoldEditor = ({ routeId, src, size, holds: savedHolds, label, onDone }: HoldEditorProps) => {
  const { errorMessage, t } = useMessages();
  const saveHolds = useSaveRouteHolds(routeId);
  const narrow = useNarrowScreen();
  const svgRef = useRef<SVGSVGElement>(null);
  const tap = useRef<Tap | null>(null);
  const [holds, setHolds] = useState<RouteHold[]>(() => [...savedHolds]);
  // Earlier versions of holds in this session, newest last, for undo.
  const [history, setHistory] = useState<RouteHold[][]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const { status, flush } = useAutosave(holds, saveHolds.mutateAsync, { delayMs: SAVE_DELAY_MS, paused: drag !== null });
  const [finishing, setFinishing] = useState(false);
  const holdRefs = useRef<(SVGEllipseElement | null)[]>([]);
  const focusAfterAdd = useRef<number | null>(null);

  // A hold added by a click gets keyboard focus, so Enter, +/- and the
  // arrows act on it right away.
  useEffect(() => {
    if (focusAfterAdd.current !== null) {
      // Without preventScroll the zoomed photo would jump to the hold.
      holdRefs.current[focusAfterAdd.current]?.focus({ preventScroll: true });
      focusAfterAdd.current = null;
    }
  }, [holds.length]);

  const selectedHold = selected === null ? undefined : holds[selected];
  const longSide = Math.max(size.width, size.height);
  // Bigger holds first, so a small hold on a volume is drawn on top and stays clickable.
  const drawOrder = holds
    .map((hold, index) => ({ hold, index }))
    .toSorted((a, b) => b.hold.rx * b.hold.ry - a.hold.rx * a.hold.ry);
  const full = holds.length >= MAX_ROUTE_HOLDS;
  const problems = holdsProblems(holds);

  const remember = (previous: RouteHold[]) => setHistory((current) => [...current.slice(1 - MAX_UNDO), previous]);

  const change = (next: RouteHold[]) => {
    remember(holds);
    setHolds(next);
  };

  const undo = () => {
    const previous = history.at(-1);
    if (previous) {
      setHistory((current) => current.slice(0, -1));
      setHolds(previous);
      setSelected(null);
    }
  };

  const deselect = () => {
    setSelected(null);
    if (document.activeElement instanceof SVGElement) {
      document.activeElement.blur();
    }
  };

  // Ctrl+Z or Cmd+Z undoes, Escape lets go of the chosen hold.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      // Text fields elsewhere on the page keep their own undo.
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (event.key.toLowerCase() === "z" && (event.ctrlKey || event.metaKey) && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if (event.key === "Escape") {
        deselect();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Where the chosen hold's resize handle sits, in photo shares.
  const handleOf = (hold: RouteHold): { x: number; y: number } => {
    const gap = narrow ? (longSide * NARROW_HANDLE_GAP) / zoom : 0;
    return { x: hold.cx + hold.rx + gap / size.width, y: hold.cy + hold.ry + gap / size.height };
  };

  // What a finger here would drag: only the chosen hold or its handle, so
  // scrolling across the photo never moves a hold.
  const grabAt = (clientX: number, clientY: number): Drag["mode"] | null => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box || !selectedHold) {
      return null;
    }
    if (isOnHandle(selectedHold, handleOf(selectedHold), box, clientX, clientY)) {
      return "resize";
    }
    return holdAt(holds, box, clientX, clientY) === selected ? "move" : null;
  };

  const { frameRef, zoom, zoomBy } = usePhotoZoom({
    photoRef: svgRef,
    isGrab: (clientX, clientY) => grabAt(clientX, clientY) !== null,
    // The first finger of a pinch may have begun to drag a hold: put it back.
    onPinchStart: () => {
      tap.current = null;
      if (drag) {
        setHolds(drag.before);
        setDrag(null);
      }
    },
  });

  const pointOf = (event: PointerEvent): { x: number; y: number } | null => {
    const box = svgRef.current?.getBoundingClientRect();
    return box ? toPhotoPoint(event.clientX, event.clientY, box) : null;
  };

  const startDrag = (event: PointerEvent<SVGElement>, index: number, mode: Drag["mode"]) => {
    const point = pointOf(event);
    const hold = holds[index];
    event.stopPropagation();
    if (!point || !hold) {
      return;
    }
    svgRef.current?.setPointerCapture(event.pointerId);
    setSelected(index);
    // The hold keeps the spot under the pointer instead of jumping to it.
    setDrag({
      index,
      mode,
      pointerId: event.pointerId,
      dx: point.x - hold.cx - (mode === "resize" ? hold.rx : 0),
      dy: point.y - hold.cy - (mode === "resize" ? hold.ry : 0),
      before: holds,
      wasChosen: selected === index,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    });
  };

  const onPhotoDown = (event: PointerEvent<SVGSVGElement>) => {
    if (!isTouch(event)) {
      addAt(event);
      return;
    }
    if (!event.isPrimary) {
      return;
    }
    const mode = grabAt(event.clientX, event.clientY);
    if (mode !== null && selected !== null) {
      startDrag(event, selected, mode);
    } else {
      tap.current = { pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY };
    }
  };

  const onPhotoUp = (event: PointerEvent<SVGSVGElement>) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (box && tap.current?.pointerId === event.pointerId) {
      const hold = holdAt(holds, box, event.clientX, event.clientY);
      if (hold === null) {
        addAt(event);
      } else {
        setSelected(hold);
      }
    }
    tap.current = null;
    endDrag(event);
  };

  const onPhotoCancel = (event: PointerEvent<SVGSVGElement>) => {
    tap.current = null;
    endDrag(event);
  };

  const addAt = (event: PointerEvent<SVGElement>) => {
    const point = pointOf(event);
    if (!point || full) {
      return;
    }
    // Keeps the browser from moving focus to the photo after this press.
    event.preventDefault();
    change(addHold(holds, size, point.x, point.y));
    setSelected(holds.length);
    focusAfterAdd.current = holds.length;
  };

  // Shift+click adds a hold even on top of another, e.g. on a volume.
  const onHoldDown = (event: PointerEvent<SVGElement>, index: number) => {
    if (isTouch(event)) {
      // The photo handles touch, by distance rather than by the shape hit.
      return;
    }
    if (event.shiftKey) {
      event.stopPropagation();
      addAt(event);
    } else {
      startDrag(event, index, "move");
    }
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (
      tap.current?.pointerId === event.pointerId &&
      Math.hypot(event.clientX - tap.current.clientX, event.clientY - tap.current.clientY) > TOUCH_SLOP_PX
    ) {
      tap.current = null;
    }
    const point = pointOf(event);
    if (!drag || drag.pointerId !== event.pointerId || !point) {
      return;
    }
    if (!drag.moved) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < (isTouch(event) ? TOUCH_SLOP_PX : CLICK_SLOP_PX)) {
        return;
      }
      setDrag({ ...drag, moved: true });
    }
    setHolds((current) =>
      drag.mode === "move"
        ? moveHold(current, drag.index, point.x - drag.dx, point.y - drag.dy)
        : resizeHold(current, drag.index, point.x - drag.dx, point.y - drag.dy),
    );
  };

  const endDrag = (event: PointerEvent<SVGSVGElement>) => {
    if (drag?.pointerId !== event.pointerId) {
      return;
    }
    const hold = holds[drag.index];
    if (holds !== drag.before) {
      remember(drag.before);
    } else if (drag.mode === "move" && drag.wasChosen && hold) {
      // A click on the chosen hold cycles its role, as on board apps.
      change(setHoldRole(holds, drag.index, nextHoldRole(hold.role)));
    }
    setDrag(null);
  };

  const remove = (index: number) => {
    change(removeHold(holds, index));
    deselect();
  };

  const onHoldKey = (event: KeyboardEvent<SVGElement>, index: number, hold: RouteHold) => {
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-KEY_STEP, 0],
      ArrowRight: [KEY_STEP, 0],
      ArrowUp: [0, -KEY_STEP],
      ArrowDown: [0, KEY_STEP],
    };
    const move = moves[event.key];
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      remove(index);
      return;
    }
    if (move) {
      change(moveHold(holds, index, hold.cx + move[0], hold.cy + move[1]));
    } else if (event.key === "+" || event.key === "=") {
      change(scaleHold(holds, index, SCALE_STEP));
    } else if (event.key === "-") {
      change(scaleHold(holds, index, 1 / SCALE_STEP));
    } else if (event.key === "Enter" || event.key === " ") {
      change(setHoldRole(holds, index, nextHoldRole(hold.role)));
    } else {
      return;
    }
    event.preventDefault();
    setSelected(index);
  };

  const finish = async () => {
    setFinishing(true);
    const ok = await flush();
    setFinishing(false);
    if (ok) {
      onDone();
    }
  };

  const setRole = (role: HoldRole) => {
    if (selected !== null && selectedHold?.role !== role) {
      change(setHoldRole(holds, selected, role));
    }
  };

  const scale = (factor: number) => {
    if (selected !== null) {
      change(scaleHold(holds, selected, factor));
    }
  };

  const zoomPhoto = (factor: number) => zoomBy(factor, selectedHold ? { x: selectedHold.cx, y: selectedHold.cy } : undefined);

  const handle = selectedHold ? handleOf(selectedHold) : null;
  const setupProblems = <RouteSetupProblems id="hold-editor-problems" problems={problems} />;
  const saveStatus = (
    <output className={styles.saveStatus}>
      {status === "saving" ? t("holdEditor.saving") : status === "saved" ? t("holdEditor.saved") : null}
    </output>
  );
  const undoButton = (
    <Button variant="secondary" disabled={history.length === 0} onClick={undo}>
      {t("holdEditor.undo")}
    </Button>
  );
  const doneButton = (
    <Button
      pending={finishing}
      disabled={problems.length > 0}
      aria-describedby={problems.length > 0 ? "hold-editor-problems" : undefined}
      onClick={() => void finish()}
    >
      {t("holdEditor.done")}
    </Button>
  );
  const zoomControls = (
    <fieldset className={styles.zoom} aria-label={t("holdEditor.zoom")}>
      <Button
        variant="secondary"
        className={styles.zoomButton}
        disabled={zoom <= MIN_ZOOM}
        aria-label={t("holdEditor.zoomOut")}
        onClick={() => zoomPhoto(1 / ZOOM_STEP)}
      >
        −
      </Button>
      <output>{formatPercent(zoom)}</output>
      <Button
        variant="secondary"
        className={styles.zoomButton}
        disabled={zoom >= MAX_ZOOM}
        aria-label={t("holdEditor.zoomIn")}
        onClick={() => zoomPhoto(ZOOM_STEP)}
      >
        +
      </Button>
    </fieldset>
  );
  const saveError =
    status === "error" ? (
      <div role="alert" className={styles.error}>
        <p>{t("holdEditor.saveFailed", { reason: errorMessage(toErrorCode(saveHolds.error)) })}</p>
        <Button variant="secondary" onClick={() => void flush()}>
          {t("common.retry")}
        </Button>
      </div>
    ) : null;
  // Always shown, so the photo does not move when a hold is chosen; its buttons
  // wait for a chosen hold. On a phone it shares one bar with size, undo and
  // Done.
  const holdControls = (
    <fieldset className={styles.roles} disabled={!selectedHold}>
      <legend>
        {selectedHold ? t("holdEditor.role") : full ? t("holdEditor.full") : t(narrow ? "holdEditor.noneSelectedShort" : "holdEditor.noneSelected")}
      </legend>
      {holdRole.options.map((role) => (
        <Button
          key={role}
          variant={selectedHold?.role === role ? "primary" : "secondary"}
          aria-pressed={selectedHold?.role === role}
          onClick={() => setRole(role)}
        >
          {t(holdRoleKey(role))}
        </Button>
      ))}
      {narrow ? null : (
        <>
          <Button variant="secondary" onClick={() => scale(1 / SCALE_STEP)}>
            {t("holdEditor.smaller")}
          </Button>
          <Button variant="secondary" onClick={() => scale(SCALE_STEP)}>
            {t("holdEditor.bigger")}
          </Button>
          <Button variant="secondary" onClick={() => selected !== null && remove(selected)}>
            {t("holdEditor.remove")}
          </Button>
        </>
      )}
    </fieldset>
  );

  return (
    <div className={styles.editor}>
      <p className={styles.hint}>{t(narrow ? "holdEditor.touchHint" : "holdEditor.hint")}</p>
      {narrow ? null : (
        <div className={styles.toolbar}>
          {holdControls}
          <div className={styles.actions}>
            {saveStatus}
            {undoButton}
            {doneButton}
          </div>
          {setupProblems}
          {saveError}
        </div>
      )}
      <div className={styles.photoActions}>{zoomControls}</div>

      <div ref={frameRef} className={styles.frame} data-zoomed={zoom > MIN_ZOOM}>
        <RoutePhoto
          ref={svgRef}
          src={src}
          width={size.width}
          height={size.height}
          holds={holds}
          label={label}
          className={styles.canvas}
          style={{ width: `${zoom * 100}%` }}
          onPointerDown={onPhotoDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPhotoUp}
          onPointerCancel={onPhotoCancel}
        >
          {drawOrder.map(({ hold, index }) => {
            const cx = hold.cx * size.width;
            const cy = hold.cy * size.height;
            const rx = hold.rx * size.width;
            const ry = hold.ry * size.height;
            const isSelected = index === selected;
            return (
              <g key={index}>
                <ellipse
                  // An SVG shape cannot be a <button>, so it takes the role.
                  // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
                  role="button"
                  ref={(element) => {
                    holdRefs.current[index] = element;
                  }}
                  cx={cx}
                  cy={cy}
                  rx={rx}
                  ry={ry}
                  className={[styles.hold, isSelected ? styles.selected : ""].join(" ")}
                  vectorEffect="non-scaling-stroke"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={t("holdEditor.holdLabel", { number: index + 1, role: t(holdRoleKey(hold.role)) })}
                  onPointerDown={(event) => onHoldDown(event, index)}
                  onFocus={() => setSelected(index)}
                  onKeyDown={(event) => onHoldKey(event, index, hold)}
                />
              </g>
            );
          })}
          {handle && selected !== null ? (
            // A small dot that does not hide the hold, with a bigger area around it to grab.
            <g aria-hidden="true" onPointerDown={(event) => (isTouch(event) ? undefined : startDrag(event, selected, "resize"))}>
              <circle
                cx={handle.x * size.width}
                cy={handle.y * size.height}
                r={(longSide * HANDLE_GRAB_RADIUS) / zoom}
                className={styles.handleGrab}
              />
              <circle
                cx={handle.x * size.width}
                cy={handle.y * size.height}
                r={(longSide * (narrow ? NARROW_HANDLE_RADIUS : HANDLE_RADIUS)) / zoom}
                className={styles.handle}
              />
            </g>
          ) : null}
        </RoutePhoto>
      </div>
      {narrow ? (
        <>
          <div className={styles.toolbar}>
            {holdControls}
            <div className={styles.sizeRow}>
              <Button
                variant="secondary"
                className={styles.iconButton}
                disabled={!selectedHold}
                aria-label={t("holdEditor.smaller")}
                onClick={() => scale(1 / SCALE_STEP)}
              >
                −
              </Button>
              <Button
                variant="secondary"
                className={styles.iconButton}
                disabled={!selectedHold}
                aria-label={t("holdEditor.bigger")}
                onClick={() => scale(SCALE_STEP)}
              >
                +
              </Button>
              <Button
                variant="secondary"
                disabled={!selectedHold}
                onClick={() => selected !== null && remove(selected)}
              >
                {t("holdEditor.remove")}
              </Button>
            </div>
            <div className={styles.finishRow}>
              {undoButton}
              {doneButton}
            </div>
            {saveStatus}
            {saveError}
          </div>
          {setupProblems}
        </>
      ) : null}
    </div>
  );
};
