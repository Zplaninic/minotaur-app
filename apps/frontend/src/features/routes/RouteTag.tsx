import type { FrenchGrade, GradeBandResponse } from "@repo/shared";
import { prefersDarkText } from "../../lib/contrast";
import { useMessages } from "../../lib/messages";
import styles from "./RouteTag.module.css";

type RouteTagProps = {
  grade: FrenchGrade;
  gradeBand: GradeBandResponse | null;
  size?: "md" | "lg";
};

// Like the tape tag at a route's start hold: the grade on its grade band's
// color. Grades no band covers get the brand's dark green.
export const RouteTag = ({ grade, gradeBand, size = "md" }: RouteTagProps) => {
  const { t } = useMessages();
  const dark = gradeBand !== null && prefersDarkText(gradeBand.hex);
  return (
    <span
      className={[styles.tag, styles[size], dark ? styles.darkText : styles.lightText].join(" ")}
      // The gym's own band color comes from data, not from the design tokens.
      style={gradeBand ? { backgroundColor: gradeBand.hex } : undefined}
    >
      <span className={styles.grade}>{grade}</span>
      <span className={styles.visuallyHidden}>{gradeBand ? gradeBand.name : t("route.noGradeBand")}</span>
    </span>
  );
};
