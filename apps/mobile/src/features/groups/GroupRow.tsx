import type { GroupResponse } from "@repo/shared";
import { isGroupOverLimit } from "@repo/shared/client";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useMessages } from "../../lib/messages";
import {
  bodyLineHeight,
  borders,
  colors,
  fonts,
  fontSizes,
  minTouchSize,
  radii,
  shadows,
  spacing,
} from "../../theme/tokens";
import { groupMemberCount, groupName, groupSchedule, groupTrainer } from "./groupName";

type GroupRowProps = {
  group: GroupResponse;
  // The logged-in trainer's own group.
  mine?: boolean;
  onPress: () => void;
};

export const GroupRow = ({ group, mine = false, onPress }: GroupRowProps) => {
  const { t } = useMessages();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t("groups.open", { name: groupName(group, t) })}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <Text style={styles.name}>{groupSchedule(group, t)}</Text>
      <Text style={styles.detail}>{groupTrainer(group, t)}</Text>
      <View style={styles.tags}>
        <Text style={styles.detail}>{groupMemberCount(group, t)}</Text>
        {mine ? <Text style={styles.mine}>{t("dashboard.today.mine")}</Text> : null}
        {isGroupOverLimit(group) ? <Text style={styles.overLimit}>{t("groups.overLimit")}</Text> : null}
      </View>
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
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing[2],
  },
  mine: {
    paddingHorizontal: spacing[3],
    borderRadius: radii.pill,
    overflow: "hidden",
    backgroundColor: colors.greenLight30,
    color: colors.greenDark,
    fontFamily: fonts.bodySemibold,
    fontSize: fontSizes.sm,
    lineHeight: bodyLineHeight(fontSizes.sm),
  },
  overLimit: {
    paddingHorizontal: spacing[3],
    borderWidth: borders.width,
    borderColor: colors.red50,
    borderRadius: radii.pill,
    overflow: "hidden",
    backgroundColor: colors.red10,
    color: colors.greenDark,
    fontFamily: fonts.bodySemibold,
    fontSize: fontSizes.sm,
    lineHeight: bodyLineHeight(fontSizes.sm),
  },
});
