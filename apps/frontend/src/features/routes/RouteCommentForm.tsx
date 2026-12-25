import { createRouteCommentBody, MAX_ROUTE_COMMENT_LENGTH } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useId, useState, type FormEvent } from "react";
import { useAddRouteComment } from "../../api/routes";
import { Button } from "../../components/Button";
import fieldStyles from "../../components/Field.module.css";
import { FieldLabel } from "../../components/FieldLabel";
import { FieldMessage } from "../../components/FieldMessage";
import { useMessages } from "../../lib/messages";
import styles from "./RouteCommentForm.module.css";

// A comment on the route by the logged-in user, seen by everyone who sees the route.
export const RouteCommentForm = ({ routeId }: { routeId: string }) => {
  const { errorMessage, t } = useMessages();
  const id = useId();
  const errorId = `${id}-error`;
  const addComment = useAddRouteComment(routeId);
  const [text, setText] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const parsed = createRouteCommentBody.safeParse({ text });
  const error = submitted && !parsed.success ? t("routeComment.error.text", { max: MAX_ROUTE_COMMENT_LENGTH }) : undefined;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (parsed.success) {
      addComment.mutate(parsed.data, {
        onSuccess: () => {
          setText("");
          setSubmitted(false);
        },
      });
    }
  };

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <div className={fieldStyles.field}>
        <FieldLabel htmlFor={id} label={t("routeComment.text")} optional={false} />
        <textarea
          id={id}
          className={`${fieldStyles.control} ${styles.text}`}
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={MAX_ROUTE_COMMENT_LENGTH}
          rows={3}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
        <FieldMessage id={errorId} error={error} />
      </div>
      {addComment.error ? <p role="alert">{errorMessage(toErrorCode(addComment.error))}</p> : null}
      <div>
        <Button type="submit" pending={addComment.isPending}>
          {addComment.isPending ? t("routeComment.submitting") : t("routeComment.submit")}
        </Button>
      </div>
    </form>
  );
};
