import {
  ascentStatus,
  createRouteLogBody,
  FRENCH_GRADES,
  isSend,
  type AscentStatus,
  type CreateRouteLogBody,
  type FrenchGrade,
  type RouteLogResponse,
  type RouteResponse,
} from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useState, type FormEvent } from "react";
import { Button } from "../../components/Button";
import { SelectField } from "../../components/SelectField";
import { TextField } from "../../components/TextField";
import { formatCalendarDate, formatNumber } from "../../lib/format";
import { ascentStatusKey, useMessages } from "../../lib/messages";
import { useToday } from "../../lib/useToday";
import { climbDays } from "./climbDays";
import styles from "./RouteLogForm.module.css";

const RATINGS = [1, 2, 3, 4, 5] as const;

const isGrade = (value: string): value is FrenchGrade => FRENCH_GRADES.some((grade) => grade === value);

type RouteLogFieldsProps = {
  route: Pick<RouteResponse, "setOn" | "strippedAt">;
  send: RouteLogResponse | null;
  flashAllowed: boolean;
  // The member's own attempts so far.
  attempts: number;
  initialVote: { grade: FrenchGrade | null; rating: number | null };
  onSave: (body: CreateRouteLogBody) => void;
  // Only for a send that is already saved.
  onDelete: (() => void) | undefined;
  deleting: boolean;
  pending: boolean;
  error: Error | null;
  saved: boolean;
};

// The log form's fields. A send offers only flash and redpoint and starts from
// its own values; a new log starts from the member's vote so far.
export const RouteLogFields = ({
  route,
  send,
  flashAllowed,
  attempts,
  initialVote,
  onSave,
  onDelete,
  deleting,
  pending,
  error,
  saved,
}: RouteLogFieldsProps) => {
  const { errorMessage, t } = useMessages();
  const today = useToday();
  const bounds = climbDays(route, today);
  const statuses = ascentStatus.options.filter((option) => !send || isSend(option));
  const [chosenStatus, setStatus] = useState<AscentStatus>(send?.status ?? "redpoint");
  // A flash chosen before the first log was saved turns into a redpoint.
  const status = chosenStatus === "flash" && !flashAllowed ? "redpoint" : chosenStatus;
  const [chosenDay, setClimbedOn] = useState<string | null>(send?.climbedOn ?? null);
  // Today until a day is chosen, kept inside the days the route can be climbed on.
  const climbedOn = chosenDay ?? bounds.initial;
  // A send's own grade and rating, or the member's vote so far on a new log.
  const [chosenGrade, setGrade] = useState<FrenchGrade | null>(send ? send.grade : initialVote.grade);
  // Only a send gives a grade; one chosen before switching away is kept for switching back.
  const grade = isSend(status) ? chosenGrade : null;
  const [rating, setRating] = useState<number | null>(send ? send.rating : initialVote.rating);
  const [submitted, setSubmitted] = useState(false);

  const parsed = createRouteLogBody.safeParse({ status, climbedOn, grade, rating });
  const inBounds = climbedOn >= bounds.min && climbedOn <= bounds.max;
  const validation = parsed.success && inBounds ? parsed : null;
  const dateError = !submitted
    ? undefined
    : !parsed.success
      ? t("routeLog.error.climbedOn")
      : !inBounds
        ? t("routeLog.error.climbedOnRange", { min: formatCalendarDate(bounds.min), max: formatCalendarDate(bounds.max) })
        : undefined;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (validation) {
      onSave(validation.data);
    }
  };

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      {send ? <p className={styles.hint}>{t("routeLog.editHint")}</p> : null}
      {attempts > 0 ? (
        <p className={styles.attempts}>{t("routeLog.myAttempts", { count: formatNumber(attempts) })}</p>
      ) : null}
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t("routeLog.status")}</legend>
        <div className={styles.statuses}>
          {statuses.map((option) => (
            <label key={option} className={styles.status}>
              <input
                className={styles.visuallyHidden}
                type="radio"
                name="status"
                value={option}
                checked={status === option}
                disabled={option === "flash" && !flashAllowed}
                onChange={() => setStatus(option)}
              />
              {t(ascentStatusKey(option))}
            </label>
          ))}
        </div>
        {flashAllowed ? null : <p className={styles.hint}>{t("routeLog.flashOnlyFirst")}</p>}
        {status === "attempt" ? <p className={styles.hint}>{t("routeLog.attemptPrivate")}</p> : null}
      </fieldset>
      <div className={styles.fields}>
        <TextField
          label={t("routeLog.climbedOn")}
          type="date"
          value={climbedOn}
          min={bounds.min}
          max={bounds.max}
          onChange={setClimbedOn}
          error={dateError}
          required
        />
        {isSend(status) ? (
          <SelectField
            label={t("routeLog.grade")}
            placeholder={t("routeLog.noGrade")}
            value={grade ?? ""}
            onChange={(value) => setGrade(isGrade(value) ? value : null)}
            options={FRENCH_GRADES.map((option) => ({ value: option, label: option }))}
          />
        ) : null}
      </div>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t("routeLog.rating")}</legend>
        <div className={styles.ratingRow}>
          <div className={styles.stars}>
            {RATINGS.map((stars) => (
              <label key={stars} className={styles.star}>
                <input
                  className={styles.visuallyHidden}
                  type="radio"
                  name="rating"
                  checked={rating === stars}
                  onChange={() => setRating(stars)}
                  aria-label={t("routeLog.stars", { count: String(stars) })}
                />
                <span aria-hidden="true">★</span>
              </label>
            ))}
          </div>
          <label className={styles.noRating}>
            <input
              className={styles.visuallyHidden}
              type="radio"
              name="rating"
              checked={rating === null}
              onChange={() => setRating(null)}
            />
            {t("routeLog.noRating")}
          </label>
        </div>
      </fieldset>
      {error ? <p role="alert">{errorMessage(toErrorCode(error))}</p> : null}
      {saved ? <output>{t("routeLog.saved")}</output> : null}
      <div className={styles.actions}>
        {onDelete ? (
          <Button variant="secondary" pending={deleting} onClick={onDelete}>
            {t("routeLog.delete")}
          </Button>
        ) : null}
        <Button type="submit" pending={pending}>
          {pending ? t("routeLog.submitting") : send ? t("routeLog.submitEdit") : t("routeLog.submit")}
        </Button>
      </div>
    </form>
  );
};
