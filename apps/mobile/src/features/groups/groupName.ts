import { groupAgeRangeKind } from "@repo/shared/client";
import type { GroupResponse } from "@repo/shared";
import { formatNumber, formatPersonName, formatTimeOfDay } from "../../lib/format";
import { groupAgeKey, type Translate, weekdayKey } from "../../lib/messages";

const formatAge = (age: number | null): string => (age === null ? "" : formatNumber(age));

// The group's age range, e.g. "7–10 yrs", or null when it has none.
export const groupAgeRange = (group: Pick<GroupResponse, "ageFrom" | "ageTo">, t: Translate): string | null => {
  const kind = groupAgeRangeKind(group);
  return kind === null ? null : t(groupAgeKey(kind), { from: formatAge(group.ageFrom), to: formatAge(group.ageTo) });
};

// A group has no name of its own; it is named after its trainer, age range and schedule.
export const groupName = (
  group: Pick<GroupResponse, "owner" | "days" | "from" | "to" | "ageFrom" | "ageTo">,
  t: Translate,
): string => {
  const params = {
    trainer: formatPersonName(group.owner),
    days: group.days.map((day) => t(weekdayKey(day))).join(", "),
    from: formatTimeOfDay(group.from),
    to: formatTimeOfDay(group.to),
  };
  const age = groupAgeRange(group, t);
  return age === null ? t("groups.name", params) : t("groups.nameWithAge", { ...params, age });
};

// When the group trains, e.g. "Monday, Wednesday · 5:00 PM – 6:00 PM".
export const groupSchedule = (group: Pick<GroupResponse, "days" | "from" | "to">, t: Translate): string =>
  t("groups.schedule", {
    days: group.days.map((day) => t(weekdayKey(day))).join(", "),
    from: formatTimeOfDay(group.from),
    to: formatTimeOfDay(group.to),
  });

// Who the group is for, e.g. "Ana Horvat · 7–10 yrs".
export const groupTrainer = (group: Pick<GroupResponse, "owner" | "ageFrom" | "ageTo">, t: Translate): string => {
  const trainer = formatPersonName(group.owner);
  const age = groupAgeRange(group, t);
  return age === null ? trainer : t("groups.trainerWithAge", { trainer, age });
};

export const groupMemberCount = (group: Pick<GroupResponse, "memberCount" | "maxMembers">, t: Translate): string => {
  const count = formatNumber(group.memberCount);
  return group.maxMembers === null
    ? t("groups.memberCount", { count })
    : t("groups.memberCountWithLimit", { count, max: formatNumber(group.maxMembers) });
};
