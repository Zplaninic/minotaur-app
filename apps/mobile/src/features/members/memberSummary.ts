import type { MemberResponse } from "@repo/shared";
import { ageOn } from "@repo/shared/client";
import { formatNumber, formatPersonName, joinDetails } from "../../lib/format";
import type { Translate } from "../../lib/messages";

type Summarized = Pick<MemberResponse, "name" | "surname" | "birthday" | "phone" | "guardians">;

// A member's list line: their age and their guardians' names.
export const memberSummary = (member: Pick<Summarized, "birthday" | "guardians">, t: Translate, today: Date): string =>
  joinDetails([
    member.birthday ? t("members.age", { age: formatNumber(ageOn(member.birthday, today)) }) : null,
    ...member.guardians.map(formatPersonName),
  ]);

// Who to call about a member: the first guardian with a phone number, or the
// member themselves. null when nobody has one.
export const contactPhone = (
  member: Pick<Summarized, "name" | "surname" | "phone" | "guardians">,
): { name: string; phone: string } | null => {
  for (const guardian of member.guardians) {
    if (guardian.phone) {
      return { name: formatPersonName(guardian), phone: guardian.phone };
    }
  }
  return member.phone ? { name: formatPersonName(member), phone: member.phone } : null;
};
