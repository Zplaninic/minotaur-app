import type { Month } from "@repo/shared";
import { useState } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { formatMonth } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import { WaiveMonthForm } from "./WaiveMonthForm";

type WaiveMonthButtonProps = {
  memberId: string;
  name: string;
  month: Month;
};

export const WaiveMonthButton = ({ memberId, name, month }: WaiveMonthButtonProps) => {
  const { t } = useMessages();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button
        variant="quiet"
        aria-label={t("waive.label", { name, month: formatMonth(month) })}
        onClick={() => setOpen(true)}
      >
        {t("waive.button")}
      </Button>
      <Dialog open={open} onClose={close} title={t("waive.title", { name })}>
        <WaiveMonthForm memberId={memberId} month={month} onClose={close} />
      </Dialog>
    </>
  );
};
