import type { FrenchGrade, HoldColorResponse } from "@repo/shared";
import { prefersDarkText } from "../../lib/contrast";
import { useMessages } from "../../lib/messages";
import styles from "./RouteTag.module.css";

type RouteTagProps = {
  grade: FrenchGrade;
  holdColor: HoldColorResponse | null;
  size?: "md" | "lg";
};

// Like the tape tag at a route's start hold: the grade on the route's hold
// color. Routes without one color get the brand's dark green.
export const RouteTag = ({ grade, holdColor, size = "md" }: RouteTagProps) => {
  const { t } = useMessages();
  const dark = holdColor !== null && prefersDarkText(holdColor.hex);
  return (
    <span
      className={[styles.tag, styles[size], dark ? styles.darkText : styles.lightText].join(" ")}
      // The gym's own hold color comes from data, not from the design tokens.
      style={holdColor ? { backgroundColor: holdColor.hex } : undefined}
    >
      <span className={styles.grade}>{grade}</span>
      <span className={styles.visuallyHidden}>{holdColor ? holdColor.name : t("route.noHoldColor")}</span>
    </span>
  );
};
