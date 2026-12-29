import type { MemberDiscountResponse } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useDiscounts } from "../../api/discounts";
import { useSetMemberDiscount } from "../../api/members";
import { Button } from "../../components/Button";
import { LoadingState } from "../../components/LoadingState";
import { SelectField } from "../../components/SelectField";
import { formatPercent } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import styles from "./MemberDiscountForm.module.css";

type MemberDiscountFormProps = {
  memberId: string;
  discount: MemberDiscountResponse["discount"];
  onCancel: () => void;
  onSaved: () => void;
};

// Picks one of the club's saved discounts, or none.
export const MemberDiscountForm = ({ memberId, discount, onCancel, onSaved }: MemberDiscountFormProps) => {
  const { errorMessage, t } = useMessages();
  const discounts = useDiscounts();
  const save = useSetMemberDiscount(memberId);
  const [discountId, setDiscountId] = useState(discount?.id ?? "");

  if (discounts.isPending) {
    return <LoadingState label={t("discounts.loading")} variant="card" />;
  }
  if (discounts.isError) {
    return (
      <div className={styles.form} role="alert">
        <p>{errorMessage(toErrorCode(discounts.error))}</p>
        <div>
          <Button variant="secondary" onClick={() => void discounts.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      </div>
    );
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    save.mutate({ discountId: discountId || null }, { onSuccess: onSaved });
  };

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <SelectField
        label={t("member.discount")}
        placeholder={t("memberDiscountForm.none")}
        value={discountId}
        onChange={setDiscountId}
        options={discounts.data.items.map(({ id, name, percent }) => ({
          value: id,
          label: t("memberDiscountForm.option", { name, percent: formatPercent(percent / 100) }),
        }))}
      />
      <p className={styles.hint}>
        {t("memberDiscountForm.hint")} <Link to="/subscriptions">{t("memberDiscountForm.manage")}</Link>
      </p>

      {save.error ? (
        <p role="alert" className={styles.formError}>
          {errorMessage(toErrorCode(save.error))}
        </p>
      ) : null}

      <div className={styles.actions}>
        <Button variant="secondary" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" pending={save.isPending}>
          {save.isPending ? t("discountForm.submitting") : t("discountForm.submit")}
        </Button>
      </div>
    </form>
  );
};
