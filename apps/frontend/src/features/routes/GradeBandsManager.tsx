import type { GradeBandResponse } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useState } from "react";
import { useDeleteGradeBand, useGradeBands } from "../../api/gradeBands";
import { Button } from "../../components/Button";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { Dialog } from "../../components/Dialog";
import { LoadingState } from "../../components/LoadingState";
import { useMessages } from "../../lib/messages";
import { GradeBandDot } from "./GradeBandDot";
import { GradeBandForm } from "./GradeBandForm";
import { gradeRange } from "./gradeRange";
import styles from "./SetupList.module.css";

export const GradeBandsManager = () => {
  const { errorMessage, t } = useMessages();
  const bands = useGradeBands();
  const deleteBand = useDeleteGradeBand();
  const [editing, setEditing] = useState<GradeBandResponse | null>(null);
  const [deleting, setDeleting] = useState<GradeBandResponse | null>(null);
  const closeEdit = () => setEditing(null);
  const closeDelete = () => {
    setDeleting(null);
    deleteBand.reset();
  };

  return (
    <section className={styles.section} aria-labelledby="grade-colors-title">
      <p>{t("routeSetup.intro")}</p>
      {bands.isPending ? <LoadingState label={t("routeSetup.bandsLoading")} /> : null}
      {bands.isError ? (
        <div role="alert" className={styles.state}>
          <p>{errorMessage(toErrorCode(bands.error))}</p>
          <div>
            <Button variant="secondary" onClick={() => void bands.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        </div>
      ) : null}
      {bands.isSuccess && bands.data.items.length === 0 ? (
        <p className={styles.state}>{t("routeSetup.bandsEmpty")}</p>
      ) : null}
      {bands.isSuccess && bands.data.items.length > 0 ? (
        <ul className={styles.list}>
          {bands.data.items.map((band) => (
            <li key={band.id} className={styles.item}>
              <GradeBandDot band={band} />
              <span className={styles.name}>{band.name}</span>
              <span className={styles.detail}>{gradeRange(band)}</span>
              <Button
                variant="secondary"
                onClick={() => setEditing(band)}
                aria-label={t("routeSetup.editBandLabel", { name: band.name })}
              >
                {t("routeSetup.editBand")}
              </Button>
              <Button
                variant="secondary"
                onClick={() => setDeleting(band)}
                aria-label={t("routeSetup.deleteBandLabel", { name: band.name })}
              >
                {t("common.delete")}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <GradeBandForm />
      <Dialog open={editing !== null} onClose={closeEdit} title={t("routeSetup.editBandTitle")}>
        {editing ? <GradeBandForm band={editing} onCancel={closeEdit} onSaved={closeEdit} /> : null}
      </Dialog>
      <ConfirmDialog
        open={deleting !== null}
        title={t("routeSetup.deleteBandTitle", { name: deleting?.name ?? "" })}
        message={t("routeSetup.deleteBandText")}
        confirmLabel={t("common.delete")}
        pendingLabel={t("common.deleting")}
        pending={deleteBand.isPending}
        error={deleteBand.error ? errorMessage(toErrorCode(deleteBand.error)) : undefined}
        onCancel={closeDelete}
        onConfirm={() => {
          if (deleting) {
            deleteBand.mutate(deleting.id, { onSuccess: closeDelete });
          }
        }}
      />
    </section>
  );
};
