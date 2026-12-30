import { Navigate } from "@tanstack/react-router";
import { useState } from "react";
import { useAbility, useMe } from "../api/auth";
import { Button } from "../components/Button";
import { Modal } from "../components/Modal";
import { CollectEmails } from "../features/dashboard/CollectEmails";
import { Dashboard } from "../features/dashboard/Dashboard";
import { formatLongDate } from "../lib/format";
import { useMessages } from "../lib/messages";
import { useToday } from "../lib/useToday";
import styles from "./HomePage.module.css";

export const HomePage = () => {
  const { t } = useMessages();
  const ability = useAbility();
  const me = useMe();
  const today = useToday();
  const [collecting, setCollecting] = useState(false);
  const canReadAttendance = ability.can("read", "Attendance");
  const canCollectEmails = ability.can("export", "Member") && ability.can("read", "Subscription");

  // A climber has no dashboard: the routes are their home.
  if (!canReadAttendance && ability.can("read", "Route")) {
    return <Navigate to="/routes" replace />;
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.greeting}>
          <h1>{me.data ? t("home.greeting", { name: me.data.name }) : t("app.name")}</h1>
          <p className={styles.date}>{formatLongDate(today)}</p>
        </div>
        {canCollectEmails ? (
          <Button variant="secondary" onClick={() => setCollecting(true)}>
            {t("collectEmails.open")}
          </Button>
        ) : null}
      </div>
      {canReadAttendance ? <Dashboard /> : null}
      {/* A plain Modal: its fields are filters, so closing loses nothing. */}
      <Modal open={collecting} onClose={() => setCollecting(false)} title={t("collectEmails.title")}>
        <CollectEmails />
      </Modal>
    </div>
  );
};
