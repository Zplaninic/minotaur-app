import {
  ascentStatus,
  canLogFlash,
  climbDateBounds,
  createRouteLogBody,
  FRENCH_GRADES,
  isSend,
  type AscentStatus,
  type FrenchGrade,
  type RouteResponse,
} from "@repo/shared";
import { myRouteVote, toErrorCode, toIsoDate } from "@repo/shared/client";
import { useState, type FormEvent } from "react";
import { useMe } from "../../api/auth";
import { useLogAscent, useRouteLogs } from "../../api/routes";
import { Button } from "../../components/Button";
import { SelectField } from "../../components/SelectField";
import { TextField } from "../../components/TextField";
import { formatCalendarDate } from "../../lib/format";
import { ascentStatusKey, useMessages } from "../../lib/messages";
import { useToday } from "../../lib/useToday";
import styles from "./RouteLogForm.module.css";

const RATINGS = [1, 2, 3, 4, 5] as const;

const isGrade = (value: string): value is FrenchGrade => FRENCH_GRADES.some((grade) => grade === value);

type RouteLogFormProps = {
  route: Pick<RouteResponse, "id" | "setOn" | "strippedAt" | "myBestStatus">;
};

// Logs an ascent or attempt of the route for the logged-in member. A flash
// is offered only as the member's first log, and the day lies between the
// day the route was set and today, or the day it was stripped.
export const RouteLogForm = ({ route }: RouteLogFormProps) => {
  const { errorMessage, t } = useMessages();
  const today = useToday();
  const logAscent = useLogAscent(route.id);
  const me = useMe();
  const logs = useRouteLogs(route.id);
  const vote = myRouteVote(logs.data?.items ?? [], me.data?.userId ?? "");
  const bounds = climbDateBounds(
    { setOn: route.setOn, strippedOn: route.strippedAt ? toIsoDate(new Date(route.strippedAt)) : null },
    today,
  );
  const flashAllowed = canLogFlash(route.myBestStatus);
  const [chosenStatus, setStatus] = useState<AscentStatus>("sent");
  // A flash chosen before the first log was saved turns into a send.
  const status = chosenStatus === "flash" && !flashAllowed ? "sent" : chosenStatus;
  const [chosenDay, setClimbedOn] = useState<string | null>(null);
  // Today until a day is chosen, kept inside the days the route can be climbed on.
  const climbedOn = chosenDay ?? (today > bounds.max ? bounds.max : today);
  // Grade and rating start as the member's current vote until they choose
  // one; undefined means not chosen yet.
  const [chosenGrade, setGrade] = useState<FrenchGrade | null | undefined>(undefined);
  // Only a send gives a grade; one chosen before switching away is kept for switching back.
  const grade = isSend(status) ? (chosenGrade === undefined ? vote.grade : chosenGrade) : null;
  const [chosenRating, setRating] = useState<number | null | undefined>(undefined);
  const rating = chosenRating === undefined ? vote.rating : chosenRating;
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
      // Grade and rating stay: they are now the member's vote.
      logAscent.mutate(validation.data, { onSuccess: () => setSubmitted(false) });
    }
  };

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t("routeLog.status")}</legend>
        <div className={styles.statuses}>
          {ascentStatus.options.map((option) => (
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
      {logAscent.error ? <p role="alert">{errorMessage(toErrorCode(logAscent.error))}</p> : null}
      {logAscent.isSuccess ? <output>{t("routeLog.saved")}</output> : null}
      <div>
        <Button type="submit" pending={logAscent.isPending}>
          {logAscent.isPending ? t("routeLog.submitting") : t("routeLog.submit")}
        </Button>
      </div>
    </form>
  );
};
