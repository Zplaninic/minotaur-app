import { Navigate } from "@tanstack/react-router";
import { useAbility, useMe } from "../api/auth";
import { MonthOverview } from "../features/dashboard/MonthOverview";
import { NeedsAttention } from "../features/dashboard/NeedsAttention";
import { TodayTrainings } from "../features/dashboard/TodayTrainings";
import { formatLongDate } from "../lib/format";
import { useMessages } from "../lib/messages";
import { useToday } from "../lib/useToday";
import styles from "./HomePage.module.css";

export const HomePage = () => {
  const { t } = useMessages();
  const ability = useAbility();
  const me = useMe();
  const today = useToday();
  const canReadAttendance = ability.can("read", "Attendance");

  // A climber has no dashboard: the routes are their home.
  if (!canReadAttendance && ability.can("read", "Route")) {
    return <Navigate to="/routes" replace />;
  }

  return (
    <div className={styles.page}>
      <div className={styles.greeting}>
        <h1>{me.data ? t("home.greeting", { name: me.data.name }) : t("app.name")}</h1>
        <p className={styles.date}>{formatLongDate(today)}</p>
      </div>
      {canReadAttendance ? (
        <div className={styles.dashboard}>
          {ability.can("read", "Group") ? <TodayTrainings /> : null}
          <NeedsAttention />
          <MonthOverview />
        </div>
      ) : null}
    </div>
  );
};
