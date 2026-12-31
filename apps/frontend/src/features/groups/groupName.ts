import { groupAgeRangeKind } from "@repo/shared/client";
import type { GroupResponse } from "@repo/shared";
import { formatFirstName, formatNumber, formatTimeOfDay } from "../../lib/format";
import { groupAgeKey, type Translate, weekdayKey } from "../../lib/messages";

const formatAge = (age: number | null): string => (age === null ? "" : formatNumber(age));

// The group's age range, e.g. "7–10 yrs", or null when it has none.
export const groupAgeRange = (group: Pick<GroupResponse, "ageFrom" | "ageTo">, t: Translate): string | null => {
  const kind = groupAgeRangeKind(group);
  return kind === null ? null : t(groupAgeKey(kind), { from: formatAge(group.ageFrom), to: formatAge(group.ageTo) });
};

// A group has no name of its own; it is named after its trainer's
// first name, age range and schedule.
export const groupName = (
  group: Pick<GroupResponse, "owner" | "days" | "from" | "to" | "ageFrom" | "ageTo">,
  t: Translate,
): string => {
  const params = {
    trainer: formatFirstName(group.owner.name),
    days: group.days.map((day) => t(weekdayKey(day))).join(", "),
    from: formatTimeOfDay(group.from),
    to: formatTimeOfDay(group.to),
  };
  const age = groupAgeRange(group, t);
  return age === null ? t("groups.name", params) : t("groups.nameWithAge", { ...params, age });
};
