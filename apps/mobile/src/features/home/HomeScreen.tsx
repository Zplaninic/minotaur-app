import { useAbility } from "../../api/auth";
import { Screen } from "../../components/Screen";
import { MonthOverview } from "./MonthOverview";
import { NeedsAttention } from "./NeedsAttention";
import { TodayTrainings } from "./TodayTrainings";

// The dashboard. The other sections, the language and log out are in the header's menu.
export const HomeScreen = () => {
  const ability = useAbility();

  return (
    <Screen belowHeader>
      {ability.can("read", "Attendance") ? (
        <>
          {ability.can("read", "Group") ? <TodayTrainings /> : null}
          <NeedsAttention />
          <MonthOverview />
        </>
      ) : null}
    </Screen>
  );
};
