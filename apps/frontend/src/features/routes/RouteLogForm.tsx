import { canLogFlash, type CreateRouteLogBody, type RouteResponse } from "@repo/shared";
import { mySend, myRouteVote } from "@repo/shared/client";
import { useMe } from "../../api/auth";
import { useDeleteRouteLog, useLogAscent, useRouteLogs, useUpdateRouteLog } from "../../api/routes";
import { LoadingState } from "../../components/LoadingState";
import { useMessages } from "../../lib/messages";
import { countMyAttempts } from "./countMyAttempts";
import { RouteLogFields } from "./RouteLogFields";
import styles from "./RouteLogForm.module.css";

type RouteLogFormProps = {
  route: Pick<RouteResponse, "id" | "setOn" | "strippedAt" | "myBestStatus">;
  // Called once a log is saved or deleted, e.g. to close a popup.
  onDone?: () => void;
};

// Before the member sends the route, logs an attempt, a redpoint, or a flash
// as their first log. After it, edits that send: a member has one send per route.
export const RouteLogForm = ({ route, onDone }: RouteLogFormProps) => {
  const { t } = useMessages();
  const me = useMe();
  const logs = useRouteLogs(route.id);
  const logAscent = useLogAscent(route.id);
  const updateLog = useUpdateRouteLog(route.id);
  const deleteLog = useDeleteRouteLog(route.id);

  if (logs.isPending || me.isPending) {
    return (
      <div className={styles.loading}>
        <LoadingState label={t("routeLog.loading")} />
      </div>
    );
  }
  const userId = me.data?.userId ?? "";
  const items = logs.data?.items ?? [];
  const send = mySend(items, userId);
  const myLogCount = items.filter((log) => log.user.id === userId).length;
  const save = (body: CreateRouteLogBody) => {
    const options = { onSuccess: onDone };
    if (send) {
      updateLog.mutate({ logId: send.id, body }, options);
    } else {
      logAscent.mutate(body, options);
    }
  };
  const mutation = send ? updateLog : logAscent;

  return (
    <RouteLogFields
      // A new form once the route is sent, so its fields start from the send.
      key={send?.id ?? "new"}
      route={route}
      send={send}
      // A flash is a send on the first try: only the send itself may be one.
      flashAllowed={send ? myLogCount === 1 : canLogFlash(route.myBestStatus)}
      attempts={countMyAttempts(items, userId)}
      initialVote={myRouteVote(items, userId)}
      onSave={save}
      onDelete={send ? () => deleteLog.mutate(send.id, { onSuccess: onDone }) : undefined}
      deleting={deleteLog.isPending}
      pending={mutation.isPending}
      error={mutation.error ?? deleteLog.error}
      saved={logAscent.isSuccess || updateLog.isSuccess}
    />
  );
};
