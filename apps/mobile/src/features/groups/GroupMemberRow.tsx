import Ionicons from "@expo/vector-icons/Ionicons";
import type { GroupMemberResponse } from "@repo/shared";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { CallButton } from "../../components/CallButton";
import { NewBadge } from "../../components/NewBadge";
import { formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import {
  bodyLineHeight,
  borders,
  colors,
  fonts,
  fontSizes,
  iconSize,
  minTouchSize,
  opacity,
  radii,
  shadows,
  spacing,
} from "../../theme/tokens";
import { contactPhone, memberSummary } from "../members/memberSummary";

type GroupMemberRowProps = {
  member: GroupMemberResponse;
  // Without it the row cannot be tapped.
  onOpen?: (() => void) | undefined;
  // Without it the row has no remove button.
  onRemove?: (() => void) | undefined;
  disabled?: boolean;
};

// A tap on the row opens the member; the call button beside it rings their guardian.
export const GroupMemberRow = ({ member, onOpen, onRemove, disabled = false }: GroupMemberRowProps) => {
  const { t } = useMessages();
  // Fixed for the life of the row, so the age does not change while it is shown.
  const [today] = useState(() => new Date());
  const summary = memberSummary(member, t, today);
  const contact = contactPhone(member);
  return (
    <View style={styles.row}>
      <View style={styles.line}>
        <Pressable
          onPress={onOpen}
          disabled={!onOpen}
          accessible
          accessibilityRole={onOpen ? "button" : undefined}
          accessibilityHint={onOpen ? t("members.openLabel", { name: formatPersonName(member) }) : undefined}
          style={({ pressed }) => [styles.details, pressed && styles.pressed]}
        >
          <View style={styles.nameLine}>
            <Text style={styles.name}>{formatPersonName(member)}</Text>
            {member.isNew ? <NewBadge /> : null}
          </View>
          {summary ? <Text style={styles.detail}>{summary}</Text> : null}
        </Pressable>
        {contact ? <CallButton phone={contact.phone} label={t("contact.call", { name: contact.name })} /> : null}
        {onRemove ? (
          <Pressable
            onPress={onRemove}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={t("groupMembers.removeLabel", { name: formatPersonName(member) })}
            accessibilityState={{ disabled }}
            style={({ pressed }) => [styles.remove, pressed && styles.pressed, disabled && styles.disabled]}
          >
            <Ionicons name="person-remove-outline" size={iconSize} color={colors.greenDark} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    marginHorizontal: spacing[4],
    marginBottom: spacing[2],
    borderRadius: radii.lg,
    ...shadows.raised,
    backgroundColor: colors.beige10,
    overflow: "hidden",
  },
  line: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  details: {
    flex: 1,
    minHeight: minTouchSize,
    justifyContent: "center",
    gap: spacing[1],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
  },
  pressed: {
    backgroundColor: colors.greenLight20,
  },
  nameLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing[2],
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
  remove: {
    minWidth: minTouchSize,
    minHeight: minTouchSize,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing[4],
    borderLeftWidth: borders.width,
    borderLeftColor: colors.greenDark20,
  },
  disabled: {
    opacity: opacity.disabled,
  },
});
