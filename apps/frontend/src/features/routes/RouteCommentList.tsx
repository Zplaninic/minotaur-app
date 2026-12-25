import { toErrorCode } from "@repo/shared/client";
import { useAbility, useMe } from "../../api/auth";
import { useDeleteRouteComment, useRouteComments } from "../../api/routes";
import { Button } from "../../components/Button";
import { LoadingState } from "../../components/LoadingState";
import { formatDateTime, formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import styles from "./RouteCommentList.module.css";

// Everyone's comments on the route, newest first. Users remove their own;
// trainers and admins remove anyone's.
export const RouteCommentList = ({ routeId }: { routeId: string }) => {
  const { errorMessage, t } = useMessages();
  const me = useMe();
  const canRemoveAny = useAbility().can("delete", "OthersRouteComments");
  const comments = useRouteComments(routeId);
  const deleteComment = useDeleteRouteComment(routeId);

  if (comments.isPending) {
    return <LoadingState label={t("routeComment.loading")} />;
  }
  if (comments.isError) {
    return (
      <div role="alert" className={styles.state}>
        <p>{errorMessage(toErrorCode(comments.error))}</p>
        <div>
          <Button variant="secondary" onClick={() => void comments.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      </div>
    );
  }
  if (comments.data.items.length === 0) {
    return <p className={styles.state}>{t("routeComment.empty")}</p>;
  }

  return (
    <>
      {deleteComment.error ? <p role="alert">{errorMessage(toErrorCode(deleteComment.error))}</p> : null}
      <ul className={styles.list}>
        {comments.data.items.map((comment) => (
          <li key={comment.id} className={styles.item}>
            <div className={styles.meta}>
              <span className={styles.who}>{formatPersonName(comment.user)}</span>
              <time className={styles.date} dateTime={comment.createdAt}>
                {formatDateTime(comment.createdAt)}
              </time>
              {canRemoveAny || comment.user.id === me.data?.userId ? (
                <Button
                  variant="secondary"
                  className={styles.delete}
                  pending={deleteComment.isPending && deleteComment.variables === comment.id}
                  onClick={() => deleteComment.mutate(comment.id)}
                  aria-label={t("routeComment.deleteLabel", { name: formatPersonName(comment.user) })}
                >
                  {t("common.delete")}
                </Button>
              ) : null}
            </div>
            <p className={styles.text}>{comment.text}</p>
          </li>
        ))}
      </ul>
    </>
  );
};
