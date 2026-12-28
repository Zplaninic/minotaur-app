import { Children, useId, useState, type ReactNode } from "react";
import { useMessages } from "../lib/messages";
import { useNarrowScreen } from "../lib/useNarrowScreen";
import { Button } from "./Button";
import styles from "./PageActions.module.css";

type PageActionsProps = {
  // What people open the page for; always in view.
  primary?: ReactNode;
  // The other actions, one element each. Phones keep them behind "More".
  children: ReactNode;
};

// The buttons in a page's header.
export const PageActions = ({ primary, children }: PageActionsProps) => {
  const { t } = useMessages();
  const narrow = useNarrowScreen();
  const othersId = useId();
  const [open, setOpen] = useState(false);
  // Actions the role may not use are null and not counted.
  const others = Children.toArray(children);

  if (!narrow || others.length === 0) {
    return (
      <div className={styles.actions}>
        {others}
        {primary}
      </div>
    );
  }
  return (
    <div className={primary ? styles.row : styles.beside}>
      {primary}
      <Button variant="secondary" aria-expanded={open} aria-controls={othersId} onClick={() => setOpen(!open)}>
        {t("common.more")}
      </Button>
      <div id={othersId} className={styles.others} hidden={!open}>
        {others}
      </div>
    </div>
  );
};
