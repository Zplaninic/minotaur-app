import styles from "./RouteListSkeleton.module.css";

const CARDS = 8;

// Card-shaped placeholders, so the photos and names land where they will stay.
export const RouteListSkeleton = ({ label }: { label: string }) => (
  <output className={styles.wrapper}>
    <span className={styles.label}>{label}</span>
    <div className={styles.list} aria-hidden="true">
      {Array.from({ length: CARDS }, (_, index) => (
        <div key={index} className={styles.card}>
          <div className={styles.media} />
          <div className={styles.body}>
            <span className={styles.bar} />
            <span className={styles.bar} />
          </div>
        </div>
      ))}
    </div>
  </output>
);
