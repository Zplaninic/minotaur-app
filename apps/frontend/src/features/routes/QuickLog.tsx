import { canLogFlash, type AscentStatus, type RouteResponse } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useLogAscent } from "../../api/routes";
import { Spinner } from "../../components/Spinner";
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
  const options: { status: AscentStatus; label: string }[] = [
    { status: "sent", label: t("routes.quick.sentLabel", { title }) },
    ...(canLogFlash(route.myBestStatus) ? [{ status: "flash" as const, label: t("routes.quick.flashLabel", { title }) }] : []),
  ];

  return (
    <div className={styles.quickLog}>
      <div className={styles.buttons}>
        {options.map((option) => {
          const pending = logAscent.isPending && logAscent.variables?.status === option.status;
          return (
            <button
              key={option.status}
              type="button"
              className={styles.button}
              disabled={logAscent.isPending}
              aria-busy={pending || undefined}
              onClick={() => log(option.status)}
              aria-label={option.label}
            >
              {pending ? <Spinner size="sm" /> : null}
              {t(option.status === "sent" ? "ascentStatus.sent" : "ascentStatus.flash")}
            </button>
          );
        })}
      </div>
      {logAscent.error ? (
        <p className={styles.error} role="alert">
          {errorMessage(toErrorCode(logAscent.error))}
        </p>
      ) : null}
    </div>
  );
};
