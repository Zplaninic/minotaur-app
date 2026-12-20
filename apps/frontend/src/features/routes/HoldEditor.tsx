import { holdRole, MAX_ROUTE_HOLDS, type HoldRole, type RouteHold } from "@repo/shared";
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

type HoldEditorProps = {
  routeId: string;
  src: string;
  size: PhotoSize;
  holds: readonly RouteHold[];
  label: string;
  onDone: () => void;
};

type Drag = { index: number; mode: "move" | "resize"; pointerId: number };

// How far one arrow key press moves a hold, and how much +/- grows or shrinks it.
const KEY_STEP = 0.005;
const SCALE_STEP = 1.15;
// How long the holds stay unchanged before they are saved.
const SAVE_DELAY_MS = 1000;

// Click the photo to add a hold, drag a hold to move it, drag its handle to
// resize it. The chosen hold's role is set with the buttons or Enter. Changes
// save on their own; Done saves what is left and closes the editor.
export const HoldEditor = ({ routeId, src, size, holds: savedHolds, label, onDone }: HoldEditorProps) => {
  const { errorMessage, t } = useMessages();
  const saveHolds = useSaveRouteHolds(routeId);
  const svgRef = useRef<SVGSVGElement>(null);
  const [holds, setHolds] = useState<RouteHold[]>(() => [...savedHolds]);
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
  const full = holds.length >= MAX_ROUTE_HOLDS;

  const pointOf = (event: PointerEvent): { x: number; y: number } | null => {
    const box = svgRef.current?.getBoundingClientRect();
    return box ? toPhotoPoint(event.clientX, event.clientY, box) : null;
  };

  const startDrag = (event: PointerEvent<SVGElement>, index: number, mode: Drag["mode"]) => {
    event.stopPropagation();
    svgRef.current?.setPointerCapture(event.pointerId);
    setSelected(index);
    setDrag({ index, mode, pointerId: event.pointerId });
  };

  const onBackgroundDown = (event: PointerEvent<SVGSVGElement>) => {
    const point = pointOf(event);
    if (!point || full) {
      return;
    }
    // Keeps the browser from moving focus to the photo after this press.
    event.preventDefault();
    setHolds((current) => addHold(current, size, point.x, point.y));
    setSelected(holds.length);
    focusAfterAdd.current = holds.length;
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const point = pointOf(event);
    if (!drag || drag.pointerId !== event.pointerId || !point) {
      return;
    }
    setHolds((current) =>
      drag.mode === "move" ? moveHold(current, drag.index, point.x, point.y) : resizeHold(current, drag.index, point.x, point.y),
    );
  };

  const endDrag = (event: PointerEvent<SVGSVGElement>) => {
    if (drag?.pointerId === event.pointerId) {
      setDrag(null);
    }
  };

  const remove = (index: number) => {
    setHolds((current) => removeHold(current, index));
    setSelected(null);
  };

  const onHoldKey = (event: KeyboardEvent<SVGElement>, index: number, hold: RouteHold) => {
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-KEY_STEP, 0],
      ArrowRight: [KEY_STEP, 0],
      ArrowUp: [0, -KEY_STEP],
      ArrowDown: [0, KEY_STEP],
    };
    const move = moves[event.key];
    if (move) {
      setHolds((current) => moveHold(current, index, hold.cx + move[0], hold.cy + move[1]));
    } else if (event.key === "+" || event.key === "=") {
      setHolds((current) => scaleHold(current, index, SCALE_STEP));
    } else if (event.key === "-") {
      setHolds((current) => scaleHold(current, index, 1 / SCALE_STEP));
    } else if (event.key === "Enter" || event.key === " ") {
      setHolds((current) => setHoldRole(current, index, nextHoldRole(hold.role)));
    } else if (event.key === "Delete" || event.key === "Backspace") {
      remove(index);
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
    if (selected !== null) {
      setHolds((current) => setHoldRole(current, selected, role));
    }
  };

  return (
    <div className={styles.editor}>
      <p className={styles.hint}>{t("holdEditor.hint")}</p>
      <div className={styles.toolbar}>
        <div className={styles.toolbarHeader}>
          <p className={styles.count}>{t("holdEditor.count", { count: holds.length, max: MAX_ROUTE_HOLDS })}</p>
          <div className={styles.actions}>
            <output className={styles.saveStatus}>
              {status === "saving" ? t("holdEditor.saving") : status === "saved" ? t("holdEditor.saved") : null}
            </output>
            <Button pending={finishing} onClick={() => void finish()}>
              {t("holdEditor.done")}
            </Button>
          </div>
        </div>
        {/* Always shown, so the photo below does not move when a hold is chosen. */}
        <fieldset className={styles.roles} disabled={!selectedHold}>
          <legend>
            {selected !== null && selectedHold
              ? t("holdEditor.role", { number: selected + 1 })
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
        onPointerDown={onBackgroundDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {holds.map((hold, index) => {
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
                onPointerDown={(event) => startDrag(event, index, "move")}
                onFocus={() => setSelected(index)}
                onKeyDown={(event) => onHoldKey(event, index, hold)}
              />
              {isSelected ? (
                <circle
                  cx={cx + rx}
                  cy={cy + ry}
                  r={Math.max(size.width, size.height) * 0.012}
                  className={styles.handle}
                  aria-hidden="true"
                  onPointerDown={(event) => startDrag(event, index, "resize")}
                />
              ) : null}
            </g>
          );
        })}
      </RoutePhoto>
    </div>
  );
};
