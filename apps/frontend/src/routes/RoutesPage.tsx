import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { useAbility } from "../api/auth";
import { Button } from "../components/Button";
import { Dialog } from "../components/Dialog";
import { NoAccess } from "../components/NoAccess";
import { RouteFilters } from "../features/routes/RouteFilters";
import { RouteForm } from "../features/routes/RouteForm";
import { RouteList } from "../features/routes/RouteList";
import { useMessages } from "../lib/messages";
import styles from "./RoutesPage.module.css";

export const RoutesPage = () => {
  const { t } = useMessages();
  const ability = useAbility();
  const navigate = useNavigate();
  const search = useSearch({ from: "/app/routes" });
  const [adding, setAdding] = useState(false);
  const close = () => setAdding(false);

  if (!ability.can("read", "Route")) {
    return <NoAccess />;
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>{t("routes.title")}</h1>
        <div className={styles.actions}>
          {ability.can("update", "GradeBand") ? (
            <Link to="/settings/grade-colors" className={styles.setup}>
              {t("routes.setup")}
            </Link>
          ) : null}
          {ability.can("create", "Route") ? <Button onClick={() => setAdding(true)}>{t("routes.add")}</Button> : null}
        </div>
      </div>
      <RouteFilters search={search} onChange={(next) => void navigate({ to: "/routes", search: next, replace: true, resetScroll: false })} />
      <RouteList search={search} />
      <Dialog open={adding} onClose={close} title={t("routeForm.title")}>
        <RouteForm
          onCancel={close}
          onSaved={(route) => {
            close();
            void navigate({
              to: "/routes/$routeId/edit",
              params: { routeId: route.id },
              state: { routeListSearch: search },
            });
          }}
        />
      </Dialog>
    </div>
  );
};
