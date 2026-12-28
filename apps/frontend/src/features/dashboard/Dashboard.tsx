import { useAbility } from "../../api/auth";
import styles from "./Dashboard.module.css";
import { MonthOverview } from "./MonthOverview";
import { NeedsAttention } from "./NeedsAttention";
import { TodayTrainings } from "./TodayTrainings";
import { useDashboardProgress } from "./useDashboardProgress";

// The start page's sections for the team.
export const Dashboard = () => {
  const ability = useAbility();
  const ready = useDashboardProgress();
  return (
    <div className={styles.dashboard}>
      {ability.can("read", "Group") ? <TodayTrainings /> : null}
      <div className={ready.attention ? undefined : styles.waiting}>
        <NeedsAttention />
      </div>
      <div className={ready.overview ? undefined : styles.waiting}>
        <MonthOverview />
      </div>
    </div>
  );
};
