import { toErrorCode } from "@repo/shared/client";
import { useRouter } from "expo-router";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAbility } from "../../api/auth";
import { useArchiveGroup, useGroup, useGroupMembers, useRemoveGroupMember } from "../../api/groups";
import { Button } from "../../components/Button";
import { confirmRemove } from "../../lib/confirmRemove";
import { formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import { useManualRefresh } from "../../lib/useManualRefresh";
import { bodyLineHeight, colors, fonts, fontSizes, headingLineHeight, radii, spacing } from "../../theme/tokens";
import { GroupMemberRow } from "./GroupMemberRow";
import { groupMemberCount, groupSchedule, groupTrainer } from "./groupName";
import { SkeletonList } from "../../components/SkeletonList";

type GroupScreenProps = {
  groupId: string;
};

export const GroupScreen = ({ groupId }: GroupScreenProps) => {
  const { errorMessage, t } = useMessages();
  const router = useRouter();
  const ability = useAbility();
  const group = useGroup(groupId);
  const members = useGroupMembers(groupId);
  const removeMember = useRemoveGroupMember(groupId);
  const archiveGroup = useArchiveGroup(groupId);
  const canChange = ability.can("update", "Group");
  const changeError = removeMember.error ?? archiveGroup.error;
  const refetchAll = () => Promise.all([group.refetch(), members.refetch()]);
  const refetch = () => void refetchAll();
  const { refreshing, onRefresh } = useManualRefresh(refetchAll);

  if (group.isPending || members.isPending) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["right", "bottom", "left"]}>
        <View style={styles.skeleton}>
          <SkeletonList label={t("group.loading")} />
        </View>
      </SafeAreaView>
    );
  }
  if (group.isError || members.isError) {
    const code = toErrorCode(group.error ?? members.error);
    return (
      <SafeAreaView style={styles.safeArea} edges={["right", "bottom", "left"]}>
        <View style={styles.state} accessibilityLiveRegion="polite">
          {code === "NETWORK_ERROR" ? (
            <Text accessibilityRole="header" style={styles.title}>
              {t("group.offlineTitle")}
            </Text>
          ) : null}
          <Text style={styles.text}>{errorMessage(code)}</Text>
          <Button label={t("common.retry")} variant="secondary" onPress={refetch} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["right", "bottom", "left"]}>
      <FlatList
        data={members.data.items}
        keyExtractor={(member) => member.id}
        renderItem={({ item }) => (
          <GroupMemberRow
            member={item}
            onOpen={
              ability.can("read", "Member")
                ? () => router.push({ pathname: "/members/[id]", params: { id: item.id } })
                : undefined
            }
            onRemove={
              canChange
                ? () =>
                    confirmRemove({
                      title: t("groupMembers.confirmTitle", { name: formatPersonName(item) }),
                      message: t("groupMembers.confirmText"),
                      onConfirm: () => removeMember.mutate(item.id),
                    })
                : undefined
            }
            disabled={removeMember.isPending}
          />
        )}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>
              {groupSchedule(group.data, t)}
            </Text>
            <Text style={styles.text}>{groupTrainer(group.data, t)}</Text>
            {ability.can("read", "Attendance") ? (
              <Button
                label={t("group.attendance")}
                onPress={() => router.push({ pathname: "/groups/[id]/attendance", params: { id: groupId } })}
              />
            ) : null}
            <Text accessibilityRole="header" style={styles.subtitle}>
              {groupMemberCount({ ...group.data, memberCount: members.data.items.length }, t)}
            </Text>
            {canChange ? (
              <Button
                label={t("groupMembers.add")}
                variant="secondary"
                onPress={() => router.push({ pathname: "/groups/[id]/add-member", params: { id: groupId } })}
              />
            ) : null}
            {changeError ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {errorMessage(toErrorCode(changeError))}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.state}>
            <Text style={styles.text}>{t("groupMembers.empty")}</Text>
          </View>
        }
        ListFooterComponent={
          ability.can("delete", "Group") ? (
            <View style={styles.footer}>
                <Button
                  label={archiveGroup.isPending ? t("common.deleting") : t("group.delete")}
                  variant="secondary"
                  pending={archiveGroup.isPending}
                  onPress={() =>
                    confirmRemove({
                      title: t("group.deleteConfirmTitle"),
                      message: t("group.deleteConfirmText"),
                      confirmLabel: t("common.delete"),
                      onConfirm: () => archiveGroup.mutate(undefined, { onSuccess: () => router.back() }),
                    })
                  }
                />
            </View>
          ) : undefined
        }
        refreshing={refreshing}
        onRefresh={onRefresh}
        contentContainerStyle={styles.content}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.beige40,
  },
  content: {
    flexGrow: 1,
    paddingTop: spacing[4],
    paddingBottom: spacing[6],
  },
  skeleton: {
    paddingTop: spacing[4],
  },
  header: {
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingBottom: spacing[4],
  },
  footer: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[6],
  },
  state: {
    gap: spacing[3],
    alignItems: "flex-start",
    paddingHorizontal: spacing[4],
    paddingBottom: spacing[4],
  },
  title: {
    color: colors.greenDark,
    fontFamily: fonts.displayBlack,
    fontSize: fontSizes.lg,
    lineHeight: headingLineHeight(fontSizes.lg),
  },
  subtitle: {
    color: colors.greenDark,
    fontFamily: fonts.bodySemibold,
    fontSize: fontSizes.md,
    lineHeight: bodyLineHeight(fontSizes.md),
  },
  text: {
    color: colors.greenDark,
    fontFamily: fonts.bodyRegular,
    fontSize: fontSizes.md,
    lineHeight: bodyLineHeight(fontSizes.md),
  },
  error: {
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderRadius: radii.md,
    overflow: "hidden",
    borderLeftWidth: spacing[1],
    borderLeftColor: colors.red,
    backgroundColor: colors.red10,
    color: colors.greenDark,
    fontFamily: fonts.bodyRegular,
    fontSize: fontSizes.md,
    lineHeight: bodyLineHeight(fontSizes.md),
  },
});
