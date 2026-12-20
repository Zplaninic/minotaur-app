import type { FrenchGrade } from "@repo/shared";
import styles from "./GradeBadge.module.css";

export const GradeBadge = ({ grade }: { grade: FrenchGrade }) => <span className={styles.badge}>{grade}</span>;
