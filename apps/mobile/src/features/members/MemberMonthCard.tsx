import type { MemberHistoryMonth } from "@repo/shared";
import { StyleSheet, Text, View } from "react-native";
import { formatMoney, formatMonth, formatNumber } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import { bodyLineHeight, colors, fonts, fontSizes, radii, shadows, spacing } from "../../theme/tokens";
import { groupName } from "../groups/groupName";

type MemberMonthCardProps = {
  month: MemberHistoryMonth;
};

// One month of a member: groups with attendance, subscription, payment, comment.
export const MemberMonthCard = ({ month }: MemberMonthCardProps) => {
  const { t } = useMessages();
  const { subscription } = month;
  return (
    <View style={styles.card} accessible>
      <View style={styles.titleLine}>
        <Text style={styles.title}>{formatMonth(month.month)}</Text>
        {subscription && (month.paid || subscription.days !== 0) ? (
          <Text style={month.paid ? styles.paid : styles.unpaid}>
            {t(month.paid ? "member.months.paid" : "member.months.notPaid")}
          </Text>
        ) : null}
      </View>
      {month.groups.map(({ group, sessions, attended }) => (
        <View key={group.id}>
          <Text style={styles.text}>{groupName(group, t)}</Text>
          <Text style={styles.detail}>
            {t("member.months.attended", { attended: formatNumber(attended), sessions: formatNumber(sessions) })}
          </Text>
        </View>
      ))}
      <Text style={styles.text}>
        {subscription
          ? t("member.months.subscription", { name: subscription.name, price: formatMoney(subscription.amount) })
          : t("member.months.noSubscription")}
      </Text>
      {month.comment ? <Text style={styles.detail}>{t("member.months.comment", { comment: month.comment })}</Text> : null}
    </View>
  );
};

const tag = {
  paddingHorizontal: spacing[3],
  borderRadius: radii.pill,
  overflow: "hidden",
  color: colors.greenDark,
  fontFamily: fonts.bodySemibold,
  fontSize: fontSizes.xs,
  lineHeight: bodyLineHeight(fontSizes.xs),
} as const;

const styles = StyleSheet.create({
  card: {
    gap: spacing[2],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    marginHorizontal: spacing[4],
    marginBottom: spacing[2],
    borderRadius: radii.lg,
    ...shadows.raised,
    backgroundColor: colors.beige10,
  },
  titleLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing[2],
  },
  title: {
    color: colors.greenDark,
    fontFamily: fonts.bodySemibold,
    fontSize: fontSizes.md,
    lineHeight: bodyLineHeight(fontSizes.md),
  },
  paid: {
    ...tag,
    backgroundColor: colors.greenLight,
  },
  unpaid: {
    ...tag,
    backgroundColor: colors.red10,
  },
  text: {
    color: colors.greenDark,
    fontFamily: fonts.bodyRegular,
    fontSize: fontSizes.md,
    lineHeight: bodyLineHeight(fontSizes.md),
  },
  detail: {
    color: colors.greenDark,
    fontFamily: fonts.bodyRegular,
    fontSize: fontSizes.sm,
    lineHeight: bodyLineHeight(fontSizes.sm),
  },
});
