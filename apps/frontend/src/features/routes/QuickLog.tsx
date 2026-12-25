import { canLogFlash, type AscentStatus, type RouteResponse } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useLogAscent } from "../../api/routes";
import { Button } from "../../components/Button";
import { useMessages } from "../../lib/messages";
import { useToday } from "../../lib/useToday";
import styles from "./QuickLog.module.css";

type QuickLogProps = {
  route: Pick<RouteResponse, "id" | "myBestStatus">;
  title: string;
};

// Logs a send, or a flash before the member's first log, for today, without
// opening the route.
export const QuickLog = ({ route, title }: QuickLogProps) => {
  const { errorMessage, t } = useMessages();
  const today = useToday();
  const logAscent = useLogAscent(route.id);
  const log = (status: AscentStatus) => logAscent.mutate({ status, climbedOn: today });

  return (
    <div className={styles.quickLog}>
      <Button
        variant="secondary"
        className={styles.button}
        pending={logAscent.isPending && logAscent.variables?.status === "sent"}
        disabled={logAscent.isPending}
        onClick={() => log("sent")}
        aria-label={t("routes.quick.sentLabel", { title })}
      >
        {t("ascentStatus.sent")}
      </Button>
      {canLogFlash(route.myBestStatus) ? (
        <Button
          variant="secondary"
          className={styles.button}
          pending={logAscent.isPending && logAscent.variables?.status === "flash"}
          disabled={logAscent.isPending}
          onClick={() => log("flash")}
          aria-label={t("routes.quick.flashLabel", { title })}
        >
          {t("ascentStatus.flash")}
        </Button>
      ) : null}
      {logAscent.error ? (
        <p className={styles.error} role="alert">
          {errorMessage(toErrorCode(logAscent.error))}
        </p>
      ) : null}
    </div>
  );
};
