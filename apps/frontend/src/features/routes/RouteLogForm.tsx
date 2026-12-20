import { ascentStatus, createRouteLogBody, type AscentStatus } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useState, type FormEvent } from "react";
import { useLogAscent } from "../../api/routes";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { ascentStatusKey, useMessages } from "../../lib/messages";
import { useToday } from "../../lib/useToday";
import styles from "./RouteLogForm.module.css";

// Logs an ascent or attempt of the route for the logged-in member.
export const RouteLogForm = ({ routeId }: { routeId: string }) => {
  const { errorMessage, t } = useMessages();
  const today = useToday();
  const logAscent = useLogAscent(routeId);
  const [status, setStatus] = useState<AscentStatus>("sent");
  const [climbedOn, setClimbedOn] = useState(today);
  const [submitted, setSubmitted] = useState(false);

  const validation = createRouteLogBody.safeParse({ status, climbedOn });
  const dateError = submitted && !validation.success ? t("routeLog.error.climbedOn") : undefined;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (validation.success) {
      logAscent.mutate(validation.data, { onSuccess: () => setSubmitted(false) });
    }
  };

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <fieldset className={styles.statuses}>
        <legend>{t("routeLog.status")}</legend>
        {ascentStatus.options.map((option) => (
          <label key={option} className={styles.status}>
            <input
              type="radio"
              name="status"
              value={option}
              checked={status === option}
              onChange={() => setStatus(option)}
            />
            {t(ascentStatusKey(option))}
          </label>
        ))}
      </fieldset>
      <TextField
        label={t("routeLog.climbedOn")}
        type="date"
        value={climbedOn}
        max={today}
        onChange={setClimbedOn}
        error={dateError}
        required
      />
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
