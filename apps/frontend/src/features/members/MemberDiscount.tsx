import { toErrorCode } from "@repo/shared/client";
import { useId, useState } from "react";
import { useAbility } from "../../api/auth";
import { useMemberDiscount } from "../../api/members";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { LoadingState } from "../../components/LoadingState";
import { formatPercent } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import { MemberDiscountForm } from "./MemberDiscountForm";
import styles from "./MemberDiscount.module.css";

type MemberDiscountProps = {
  memberId: string;
};

// The member's standing discount and why they have it. Render it only for
// those who may see payments.
export const MemberDiscount = ({ memberId }: MemberDiscountProps) => {
  const { errorMessage, t } = useMessages();
  const titleId = useId();
  const canEdit = useAbility().can("update", "Subscription");
  const discount = useMemberDiscount(memberId);
  const [editing, setEditing] = useState(false);
  const closeEdit = () => setEditing(false);

  return (
    <section className={styles.section} aria-labelledby={titleId}>
      <h2 id={titleId}>{t("member.discount")}</h2>
      {discount.isPending ? <LoadingState label={t("member.discountLoading")} variant="card" /> : null}
      {discount.isError ? (
        <div className={styles.card} role="alert">
          <p>{errorMessage(toErrorCode(discount.error))}</p>
          <Button variant="secondary" onClick={() => void discount.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      ) : null}
      {discount.isSuccess ? (
        <>
          <div className={styles.card}>
            <div>
              {discount.data.discountPercent === 0 ? (
                <p>{t("member.discountNone")}</p>
              ) : (
                <p className={styles.percent}>{formatPercent(discount.data.discountPercent / 100)}</p>
              )}
              {discount.data.discountDescription ? <p>{discount.data.discountDescription}</p> : null}
            </div>
            {canEdit ? (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                {t("member.discountEdit")}
              </Button>
            ) : null}
          </div>
          <Dialog open={editing} onClose={closeEdit} title={t("discountForm.title")}>
            {editing ? (
              <MemberDiscountForm
                memberId={memberId}
                discount={discount.data}
                onCancel={closeEdit}
                onSaved={closeEdit}
              />
            ) : null}
          </Dialog>
        </>
      ) : null}
    </section>
  );
};
