import type { MemberResponse } from "@repo/shared";
import { formatPersonName } from "../../lib/format";
import type { Translate } from "../../lib/messages";

type CsvMember = Pick<MemberResponse, "id" | "name" | "surname" | "birthday" | "email" | "phone" | "guardians">;

// Between the groups of one member; group names have commas of their own.
const GROUP_SEPARATOR = " | ";

// One row per member under a header row. Every guardian gets three columns of
// their own, as many sets as the member with the most guardians needs. With
// groupsOf there is also a column with the names of each member's groups.
export const memberCsvRows = (
  members: readonly CsvMember[],
  t: Translate,
  groupsOf?: (memberId: string) => readonly string[],
): string[][] => {
  const guardianSets = Math.max(1, ...members.map((member) => member.guardians.length));
  const numbers = Array.from({ length: guardianSets }, (_, index) => index + 1);

  const header = [
    t("export.column.name"),
    t("export.column.surname"),
    t("export.column.birthday"),
    t("export.column.email"),
    t("export.column.phone"),
    ...(groupsOf ? [t("export.column.groups")] : []),
    ...numbers.flatMap((number) => [
      t("export.column.guardianName", { number }),
      t("export.column.guardianEmail", { number }),
      t("export.column.guardianPhone", { number }),
    ]),
  ];

  const rows = members.map((member) => [
    member.name,
    member.surname ?? "",
    member.birthday ?? "",
    member.email ?? "",
    member.phone ?? "",
    ...(groupsOf ? [groupsOf(member.id).join(GROUP_SEPARATOR)] : []),
    ...numbers.flatMap((number) => {
      const guardian = member.guardians[number - 1];
      return guardian ? [formatPersonName(guardian), guardian.email ?? "", guardian.phone ?? ""] : ["", "", ""];
    }),
  ]);

  return [header, ...rows];
};
