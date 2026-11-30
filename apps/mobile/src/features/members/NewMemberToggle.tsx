import { toErrorCode } from "@repo/shared/client";
import { useSetMemberNew } from "../../api/members";
import { CheckboxList } from "../../components/CheckboxList";
import { useMessages } from "../../lib/messages";

type NewMemberToggleProps = {
  memberId: string;
  isNew: boolean;
};

// Marks the member as new to the club. A tap saves at once.
export const NewMemberToggle = ({ memberId, isNew }: NewMemberToggleProps) => {
  const { errorMessage, t } = useMessages();
  const setNew = useSetMemberNew(memberId);
  // While saving, show the value being saved rather than jumping back.
  const checked = setNew.isPending ? setNew.variables : isNew;
  return (
    <CheckboxList
      label={t("monthSubscriptionForm.newLabel")}
      options={[{ value: "new", label: t("monthSubscriptionForm.new") }]}
      selected={checked ? ["new"] : []}
      onToggle={() => {
        if (!setNew.isPending) {
          setNew.mutate(!checked);
        }
      }}
      error={setNew.error ? errorMessage(toErrorCode(setNew.error)) : undefined}
    />
  );
};
