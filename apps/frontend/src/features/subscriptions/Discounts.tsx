import type { DiscountResponse } from "@repo/shared";
import { useId, useState } from "react";
import { useAbility } from "../../api/auth";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { useMessages } from "../../lib/messages";
import { DiscountForm } from "./DiscountForm";
import { DiscountsTable } from "./DiscountsTable";
import styles from "./Discounts.module.css";

// The discounts the club offers. Admins pick one of them on a member's page.
export const Discounts = () => {
  const { t } = useMessages();
  const titleId = useId();
  const canCreate = useAbility().can("create", "Subscription");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<DiscountResponse | undefined>();
  const close = () => setAdding(false);
  const closeEdit = () => setEditing(undefined);

  return (
    <section className={styles.section} aria-labelledby={titleId}>
      <div className={styles.header}>
        <h2 id={titleId}>{t("discounts.title")}</h2>
        {canCreate ? (
          <Button variant="secondary" onClick={() => setAdding(true)}>
            {t("discounts.add")}
          </Button>
        ) : null}
      </div>
      <DiscountsTable onEdit={setEditing} />
      <Dialog open={adding} onClose={close} title={t("discountForm.title")}>
        {adding ? <DiscountForm onCancel={close} onSaved={close} /> : null}
      </Dialog>
      <Dialog open={editing !== undefined} onClose={closeEdit} title={t("discountForm.editTitle")}>
        {/* Keyed by discount, so the form starts fresh for each one. */}
        {editing ? <DiscountForm key={editing.id} discount={editing} onCancel={closeEdit} onSaved={closeEdit} /> : null}
      </Dialog>
    </section>
  );
};
