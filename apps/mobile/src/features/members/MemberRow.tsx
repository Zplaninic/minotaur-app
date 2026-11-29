import type { MemberResponse } from "@repo/shared";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { GuardianList } from "../../components/GuardianList";
import { formatCalendarDate, formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import { bodyLineHeight, colors, fonts, fontSizes, minTouchSize, radii, shadows, spacing } from "../../theme/tokens";

type MemberRowProps = {
  member: MemberResponse;
  // Without it the row cannot be tapped.
  onOpen?: (() => void) | undefined;
};

// Read by screen readers as one item; with onOpen, a tap opens the member.
export const MemberRow = ({ member, onOpen }: MemberRowProps) => {
  const { t } = useMessages();
  return (
    <Pressable
      onPress={onOpen}
      disabled={!onOpen}
      accessible
      accessibilityRole={onOpen ? "button" : undefined}
      accessibilityHint={onOpen ? t("members.openLabel", { name: formatPersonName(member) }) : undefined}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={styles.nameLine}>
        <Text style={styles.name}>{formatPersonName(member)}</Text>
        {member.role === "trainer" ? <Text style={styles.label}>{t("members.trainerLabel")}</Text> : null}
      </View>
      {member.birthday ? (
        <Text style={styles.detail}>{t("members.birthday", { date: formatCalendarDate(member.birthday) })}</Text>
      ) : null}
      {member.email ? <Text style={styles.detail}>{member.email}</Text> : null}
      {member.phone ? <Text style={styles.detail}>{member.phone}</Text> : null}
      <GuardianList guardians={member.guardians} />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  row: {
    minHeight: minTouchSize,
    gap: spacing[1],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    marginHorizontal: spacing[4],
    marginBottom: spacing[2],
    borderRadius: radii.lg,
    ...shadows.raised,
    backgroundColor: colors.beige10,
  },
  rowPressed: {
    backgroundColor: colors.greenLight20,
  },
  nameLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing[2],
  },
  // A small tag after the name, e.g. "Trainer".
  label: {
    paddingHorizontal: spacing[3],
    borderRadius: radii.pill,
    overflow: "hidden",
    backgroundColor: colors.greenLight,
    color: colors.greenDark,
    fontFamily: fonts.bodySemibold,
    fontSize: fontSizes.xs,
    lineHeight: bodyLineHeight(fontSizes.xs),
  },
  name: {
    color: colors.greenDark,
    fontFamily: fonts.bodySemibold,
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
