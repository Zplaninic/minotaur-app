import type { GradeBandResponse } from "@repo/shared";
import styles from "./GradeBandDot.module.css";

type GradeBandDotProps = {
  band: Pick<GradeBandResponse, "name" | "hex">;
};

// The gym's own band color, so it comes from data, not from the design tokens.
export const GradeBandDot = ({ band }: GradeBandDotProps) => (
  <>
    <span className={styles.dot} style={{ backgroundColor: band.hex }} title={band.name} aria-hidden="true" />
    <span className={styles.name}>{band.name}</span>
  </>
);
