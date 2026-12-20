import type { HoldColorResponse } from "@repo/shared";
import styles from "./HoldColorDot.module.css";

type HoldColorDotProps = {
  color: HoldColorResponse;
};

// The gym's own hold color, so it comes from data, not from the design tokens.
export const HoldColorDot = ({ color }: HoldColorDotProps) => (
  <>
    <span className={styles.dot} style={{ backgroundColor: color.hex }} title={color.name} aria-hidden="true" />
    <span className={styles.name}>{color.name}</span>
  </>
);
