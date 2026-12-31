import type { GroupAttendanceResponse } from "@repo/shared";
import { formatDecimal, formatFirstName } from "../../lib/format";
import type { Translate } from "../../lib/messages";

// One row per member under a header row: a column per session, marked when
// the member attended, then the number of sessions attended. With payments
// there are also the month's subscription, the discount, what the month costs
// after it, paid and the comment.
export const attendanceCsvRows = (
  attendance: GroupAttendanceResponse,
  t: Translate,
  withPayments: boolean,
): string[][] => {
  const header = [
    t("export.column.name"),
    t("export.column.surname"),
    ...attendance.sessions.map((session) => session.date),
    t("export.column.attended"),
    ...(withPayments
      ? [
          t("export.column.subscription"),
          t("export.column.discount"),
          t("export.column.price"),
          t("export.column.paid"),
          t("export.column.comment"),
        ]
      : []),
  ];

  const rows = attendance.members.map((member) => {
    const attended = new Set(member.attendedSessionIds);
    const marks = attendance.sessions.map((session) => (attended.has(session.id) ? t("export.present") : ""));
    return [
      formatFirstName(member.name),
      member.surname ?? "",
      ...marks,
      String(marks.filter((mark) => mark !== "").length),
      ...(withPayments
        ? [
            member.subscription?.name ?? "",
            member.subscription?.discountPercent ? String(member.subscription.discountPercent) : "",
            member.subscription ? formatDecimal(member.subscription.amount / 100) : "",
            member.subscription ? t(member.waived ? "export.waived" : member.paid ? "export.yes" : "export.no") : "",
            member.comment ?? "",
          ]
        : []),
    ];
  });

  return [header, ...rows];
};
