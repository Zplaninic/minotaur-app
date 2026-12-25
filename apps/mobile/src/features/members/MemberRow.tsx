import type { MemberResponse } from "@repo/shared";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { NewBadge } from "../../components/NewBadge";
import { formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import { bodyLineHeight, colors, fonts, fontSizes, minTouchSize, radii, shadows, spacing } from "../../theme/tokens";
import { memberSummary } from "./memberSummary";

type MemberRowProps = {
  member: MemberResponse;
  // Without it the row cannot be tapped.
  onOpen?: (() => void) | undefined;
};

// Read by screen readers as one item; with onOpen, a tap opens the member.
export const MemberRow = ({ member, onOpen }: MemberRowProps) => {
  const { t } = useMessages();
  // Fixed for the life of the row, so the age does not change while it is shown.
  const [today] = useState(() => new Date());
  const summary = memberSummary(member, t, today);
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
        {member.user?.role === "trainer" ? <Text style={styles.label}>{t("members.trainerLabel")}</Text> : null}
        {member.isNew ? <NewBadge /> : null}
      </View>
      {summary ? <Text style={styles.detail}>{summary}</Text> : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  row: {
    minHeight: minTouchSize,
    justifyContent: "center",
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
