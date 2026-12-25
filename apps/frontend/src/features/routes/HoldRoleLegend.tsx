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
          {/* A hold on the photo: a dark disc in the role's outline. */}
          <svg viewBox="0 0 24 24" className={styles.swatch} aria-hidden="true">
            <circle cx="12" cy="12" r="12" className={styles.disc} />
            <circle cx="12" cy="12" r="6.5" className={[styles.ring, styles[role]].join(" ")} />
          </svg>
          {t(holdRoleKey(role))}
        </li>
      ))}
    </ul>
  );
};
