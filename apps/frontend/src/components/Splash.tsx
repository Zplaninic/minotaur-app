import styles from "./Splash.module.css";

// The app's opening screen, while the login is checked. index.html paints the
// same symbol before the code has loaded, so the two read as one.
export const Splash = ({ label }: { label: string }) => (
  <output className={styles.splash}>
    <img src="/favicon.svg" alt="" className={styles.symbol} />
    <span className={styles.label}>{label}</span>
  </output>
);
