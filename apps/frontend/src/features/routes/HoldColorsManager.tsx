import type { HoldColorResponse } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useState } from "react";
import { useHoldColors } from "../../api/holdColors";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { LoadingState } from "../../components/LoadingState";
import { useMessages } from "../../lib/messages";
import { HoldColorDot } from "./HoldColorDot";
import { HoldColorForm } from "./HoldColorForm";
import styles from "./SetupList.module.css";

export const HoldColorsManager = () => {
  const { errorMessage, t } = useMessages();
  const colors = useHoldColors();
  const [editing, setEditing] = useState<HoldColorResponse | null>(null);
  const close = () => setEditing(null);

  return (
    <section className={styles.section} aria-labelledby="hold-colors-title">
      <h2 id="hold-colors-title">{t("routeSetup.holdColors")}</h2>
      {colors.isPending ? <LoadingState label={t("routeSetup.holdColorsLoading")} /> : null}
      {colors.isError ? (
        <div role="alert" className={styles.state}>
          <p>{errorMessage(toErrorCode(colors.error))}</p>
          <div>
            <Button variant="secondary" onClick={() => void colors.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        </div>
      ) : null}
      {colors.isSuccess && colors.data.items.length === 0 ? (
        <p className={styles.state}>{t("routeSetup.holdColorsEmpty")}</p>
      ) : null}
      {colors.isSuccess && colors.data.items.length > 0 ? (
        <ul className={styles.list}>
          {colors.data.items.map((color) => (
            <li key={color.id} className={styles.item}>
              <HoldColorDot color={color} />
              <span className={styles.name}>{color.name}</span>
              <Button
                variant="secondary"
                onClick={() => setEditing(color)}
                aria-label={t("routeSetup.editColorLabel", { name: color.name })}
              >
                {t("routeSetup.editColor")}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <HoldColorForm />
      <Dialog open={editing !== null} onClose={close} title={t("routeSetup.editColorTitle")}>
        {editing ? <HoldColorForm color={editing} onCancel={close} onSaved={close} /> : null}
      </Dialog>
    </section>
  );
};
