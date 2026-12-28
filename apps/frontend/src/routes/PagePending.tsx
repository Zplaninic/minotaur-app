import { LoadingState } from "../components/LoadingState";
import { useMessages } from "../lib/messages";

// Shown in place of a page whose code is slow to arrive.
export const PagePending = () => {
  const { t } = useMessages();
  return <LoadingState label={t("nav.opening")} variant="page" />;
};
