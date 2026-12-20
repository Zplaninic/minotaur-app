import type { SectorResponse } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useState } from "react";
import { useSectors } from "../../api/sectors";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { LoadingState } from "../../components/LoadingState";
import { useMessages } from "../../lib/messages";
import { SectorForm } from "./SectorForm";
import styles from "./SetupList.module.css";

export const SectorsManager = () => {
  const { errorMessage, t } = useMessages();
  const sectors = useSectors();
  const [editing, setEditing] = useState<SectorResponse | null>(null);
  const close = () => setEditing(null);

  return (
    <section className={styles.section} aria-labelledby="sectors-title">
      <h2 id="sectors-title">{t("routeSetup.sectors")}</h2>
      {sectors.isPending ? <LoadingState label={t("routeSetup.sectorsLoading")} /> : null}
      {sectors.isError ? (
        <div role="alert" className={styles.state}>
          <p>{errorMessage(toErrorCode(sectors.error))}</p>
          <div>
            <Button variant="secondary" onClick={() => void sectors.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        </div>
      ) : null}
      {sectors.isSuccess && sectors.data.items.length === 0 ? (
        <p className={styles.state}>{t("routeSetup.sectorsEmpty")}</p>
      ) : null}
      {sectors.isSuccess && sectors.data.items.length > 0 ? (
        <ul className={styles.list}>
          {sectors.data.items.map((sector) => (
            <li key={sector.id} className={styles.item}>
              <span className={styles.name}>{sector.name}</span>
              <span className={styles.detail}>{t("routeSetup.routeCount", { count: sector.routeCount })}</span>
              <Button
                variant="secondary"
                onClick={() => setEditing(sector)}
                aria-label={t("routeSetup.renameLabel", { name: sector.name })}
              >
                {t("routeSetup.rename")}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <SectorForm />
      <Dialog open={editing !== null} onClose={close} title={t("routeSetup.renameTitle")}>
        {editing ? <SectorForm sector={editing} onCancel={close} onSaved={close} /> : null}
      </Dialog>
    </section>
  );
};
