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
import { holdRoleKey, useMessages } from "../../lib/messages";
import { useAutosave } from "../../lib/useAutosave";
import styles from "./HoldEditor.module.css";
import { RoutePhoto } from "./RoutePhoto";
import { RouteSetupProblems } from "./RouteSetupProblems";

type HoldEditorProps = {
  routeId: string;
  src: string;
  size: PhotoSize;
  holds: readonly RouteHold[];
  label: string;
  onDone: () => void;
};

// dx, dy: where on the hold it was grabbed. before: the holds when the drag began.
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

// How far one arrow key press moves a hold, and how much +/- grows or shrinks it.
const KEY_STEP = 0.005;
const SCALE_STEP = 1.15;
// How long the holds stay unchanged before they are saved.
const SAVE_DELAY_MS = 1000;
const MAX_UNDO = 50;
// How far a pointer may wander during a click before it counts as a drag.
const CLICK_SLOP_PX = 4;
// Resize handle size, as a share of the photo's long side.
const HANDLE_RADIUS = 0.009;
const HANDLE_GRAB_RADIUS = 0.02;

// Click the photo to add a hold, drag a hold to move it, drag its handle to
// resize it. The chosen hold's role is set with the buttons or Enter. Changes
// save on their own; Done saves what is left and closes the editor, once the
// route has its start and finish holds.
export const HoldEditor = ({ routeId, src, size, holds: savedHolds, label, onDone }: HoldEditorProps) => {
  const { errorMessage, t } = useMessages();
  const saveHolds = useSaveRouteHolds(routeId);
  const svgRef = useRef<SVGSVGElement>(null);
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
      holdRefs.current[focusAfterAdd.current]?.focus();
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
      dx: point.x - hold.cx,
      dy: point.y - hold.cy,
      before: holds,
      wasChosen: selected === index,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    });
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
    if (event.shiftKey) {
      event.stopPropagation();
      addAt(event);
    } else {
      startDrag(event, index, "move");
    }
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const point = pointOf(event);
    if (!drag || drag.pointerId !== event.pointerId || !point) {
      return;
    }
    if (!drag.moved) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < CLICK_SLOP_PX) {
        return;
      }
      setDrag({ ...drag, moved: true });
    }
    setHolds((current) =>
      drag.mode === "move"
        ? moveHold(current, drag.index, point.x - drag.dx, point.y - drag.dy)
        : resizeHold(current, drag.index, point.x, point.y),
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

  return (
    <div className={styles.editor}>
      <p className={styles.hint}>{t("holdEditor.hint")}</p>
      <div className={styles.toolbar}>
        {/* Always shown, so the photo below does not move when a hold is chosen. */}
        <fieldset className={styles.roles} disabled={!selectedHold}>
          <legend>
            {selected !== null && selectedHold
              ? t("holdEditor.role")
              : full
                ? t("holdEditor.full")
                : t("holdEditor.noneSelected")}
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
          <Button variant="secondary" onClick={() => selected !== null && remove(selected)}>
            {t("holdEditor.remove")}
          </Button>
        </fieldset>
        <div className={styles.actions}>
          <output className={styles.saveStatus}>
            {status === "saving" ? t("holdEditor.saving") : status === "saved" ? t("holdEditor.saved") : null}
          </output>
          <Button variant="secondary" disabled={history.length === 0} onClick={undo}>
            {t("holdEditor.undo")}
          </Button>
          <Button
            pending={finishing}
            disabled={problems.length > 0}
            aria-describedby={problems.length > 0 ? "hold-editor-problems" : undefined}
            onClick={() => void finish()}
          >
            {t("holdEditor.done")}
          </Button>
        </div>
        <RouteSetupProblems id="hold-editor-problems" problems={problems} />
        {status === "error" ? (
          <div role="alert" className={styles.error}>
            <p>{t("holdEditor.saveFailed", { reason: errorMessage(toErrorCode(saveHolds.error)) })}</p>
            <Button variant="secondary" onClick={() => void flush()}>
              {t("common.retry")}
            </Button>
          </div>
        ) : null}
      </div>

      <RoutePhoto
        ref={svgRef}
        src={src}
        width={size.width}
        height={size.height}
        holds={holds}
        label={label}
        className={styles.canvas}
        onPointerDown={addAt}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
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
        {selectedHold && selected !== null ? (
          // A small dot that does not hide the hold, with a bigger area around it to grab.
          <g aria-hidden="true" onPointerDown={(event) => startDrag(event, selected, "resize")}>
            <circle
              cx={(selectedHold.cx + selectedHold.rx) * size.width}
              cy={(selectedHold.cy + selectedHold.ry) * size.height}
              r={longSide * HANDLE_GRAB_RADIUS}
              className={styles.handleGrab}
            />
            <circle
              cx={(selectedHold.cx + selectedHold.rx) * size.width}
              cy={(selectedHold.cy + selectedHold.ry) * size.height}
              r={longSide * HANDLE_RADIUS}
              className={styles.handle}
            />
          </g>
        ) : null}
      </RoutePhoto>
    </div>
  );
};
