import { useAbility } from "../../api/auth";
import { useDashboard } from "../../api/dashboard";
import { useGroups } from "../../api/groups";
import { useOverduePayments, useSubscriptionSummary } from "../../api/subscriptions";

// Which sections may show. Their heights depend on their data, so each one
// waits until those above it have loaded or failed; nothing in view is then
// pushed down.
export const useDashboardProgress = (): { attention: boolean; overview: boolean } => {
  const ability = useAbility();
  const canReadMoney = ability.can("read", "Subscription");
  const dashboard = useDashboard();
  const groups = useGroups();
  const month = dashboard.data?.month;
  const summary = useSubscriptionSummary(month ?? "", { enabled: canReadMoney && month !== undefined });
  const overdue = useOverduePayments({ enabled: canReadMoney });

  const trainingsSettled = !dashboard.isPending && (!ability.can("read", "Group") || !groups.isPending);
  // Without the dashboard the money is never asked for.
  const moneySettled = !canReadMoney || dashboard.isError || (!summary.isPending && !overdue.isPending);
  return { attention: trainingsSettled, overview: trainingsSettled && moneySettled };
};
