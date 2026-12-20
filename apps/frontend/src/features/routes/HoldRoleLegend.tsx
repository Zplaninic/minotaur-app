import { holdRole } from "@repo/shared";
import { holdRoleKey, useMessages } from "../../lib/messages";
import styles from "./HoldRoleLegend.module.css";

// What each outline on the photo means.
export const HoldRoleLegend = () => {
  const { t } = useMessages();
  return (
    <ul className={styles.legend} aria-label={t("route.legend")}>
      {holdRole.options.map((role) => (
        <li key={role} className={styles.item}>
          <svg viewBox="0 0 24 16" className={styles.swatch} aria-hidden="true">
            <ellipse cx="12" cy="8" rx="9" ry="5" className={[styles.outline, styles[role]].join(" ")} />
          </svg>
          {t(holdRoleKey(role))}
        </li>
      ))}
    </ul>
  );
};
