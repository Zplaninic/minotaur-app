import type { Month } from "@repo/shared";
import { monthRosterCandidates, toErrorCode } from "@repo/shared/client";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, SectionList, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAddMonthMember, useGroupAttendance } from "../../api/attendance";
import { useGroupMembers } from "../../api/groups";
import { useAllMembers } from "../../api/members";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { formatMonth, formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import { bodyLineHeight, colors, fonts, fontSizes, headingLineHeight, radii, spacing } from "../../theme/tokens";
import { GroupMemberCandidateRow } from "../groups/GroupMemberCandidateRow";
import { JoinGroupToggle } from "./JoinGroupToggle";

type AddMonthMemberScreenProps = {
  groupId: string;
  month: Month;
  // A member just created from this screen, listed on top.
  newMemberId?: string | undefined;
};

// The members who are not on the month's roster, the group's members first;
// a tap adds one. Members from outside the group can also join it, and a new
// member can be created from here.
export const AddMonthMemberScreen = ({ groupId, month, newMemberId }: AddMonthMemberScreenProps) => {
  const { errorMessage, t } = useMessages();
  const router = useRouter();
  const everyone = useAllMembers();
  const groupMembers = useGroupMembers(groupId);
  const attendance = useGroupAttendance(groupId, month);
  const addMember = useAddMonthMember(groupId, month);
  const [joinGroup, setJoinGroup] = useState(false);
  const [search, setSearch] = useState("");

  if (everyone.isPending || groupMembers.isPending || attendance.isPending) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["right", "bottom", "left"]}>
        <View style={styles.state} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.greenDark} />
          <Text style={styles.text}>{t("monthMemberForm.membersLoading")}</Text>
        </View>
      </SafeAreaView>
    );
  }
  if (everyone.isError || groupMembers.isError || attendance.isError) {
    const code = toErrorCode(everyone.error ?? groupMembers.error ?? attendance.error);
    return (
      <SafeAreaView style={styles.safeArea} edges={["right", "bottom", "left"]}>
        <View style={styles.state} accessibilityLiveRegion="polite">
          {code === "NETWORK_ERROR" ? (
            <Text accessibilityRole="header" style={styles.title}>
              {t("monthMemberForm.offlineTitle")}
            </Text>
          ) : null}
          <Text style={styles.text}>{errorMessage(code)}</Text>
          <Button
            label={t("common.retry")}
            variant="secondary"
            onPress={() => void Promise.all([everyone.refetch(), groupMembers.refetch(), attendance.refetch()])}
          />
        </View>
      </SafeAreaView>
    );
  }

  const candidates = monthRosterCandidates(everyone.data, groupMembers.data.items, attendance.data.members);
  const isNew = (id: string) => id === newMemberId;
  const query = search.trim().toLocaleLowerCase();
  const matching = candidates.filter(({ member }) => formatPersonName(member).toLocaleLowerCase().includes(query));
  const listed = matching.filter(({ member }) => !isNew(member.id));
  const sections = [
    { title: t("monthMemberForm.newMemberSection"), data: matching.filter(({ member }) => isNew(member.id)) },
    { title: t("monthMemberForm.groupMembers"), data: listed.filter(({ inGroup }) => inGroup) },
    { title: t("monthMemberForm.otherMembers"), data: listed.filter(({ inGroup }) => !inGroup) },
  ].filter((section) => section.data.length > 0);
  const anyOutsideGroup = candidates.some(({ inGroup }) => !inGroup);

  return (
    <SafeAreaView style={styles.safeArea} edges={["right", "bottom", "left"]}>
      <SectionList
        sections={sections}
        keyExtractor={({ member }) => member.id}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              {section.title}
            </Text>
          </View>
        )}
        renderItem={({ item: { member, inGroup } }) => (
          <GroupMemberCandidateRow
            member={member}
            accessibilityLabel={t("monthMemberForm.addLabel", {
              name: formatPersonName(member),
              month: formatMonth(month),
            })}
            onAdd={() =>
              addMember.mutate(
                { memberId: member.id, joinGroup: !inGroup && joinGroup },
                { onSuccess: () => router.back() },
              )
            }
            disabled={addMember.isPending}
          />
        )}
        ListHeaderComponent={
          <View style={styles.header}>
            {candidates.length > 0 ? (
              <TextField
                label={t("monthMemberForm.search")}
                value={search}
                onChangeText={setSearch}
                autoCapitalize="none"
                inputMode="search"
              />
            ) : null}
            <Button
              label={t("monthMemberForm.newMember")}
              variant="secondary"
              onPress={() =>
                router.push({ pathname: "/groups/[id]/new-month-member", params: { id: groupId, month } })
              }
            />
            {candidates.length > 0 ? (
              <Text style={styles.text}>{t("monthMemberForm.hint", { month: formatMonth(month) })}</Text>
            ) : null}
            {anyOutsideGroup ? (
              <JoinGroupToggle
                label={t("monthMemberForm.joinGroup")}
                checked={joinGroup}
                onToggle={() => setJoinGroup((checked) => !checked)}
              />
            ) : null}
            {addMember.error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {errorMessage(toErrorCode(addMember.error))}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.state}>
            <Text style={styles.text}>
              {candidates.length > 0 ? t("members.searchEmpty") : t("monthMemberForm.membersEmpty")}
            </Text>
          </View>
        }
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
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
  sectionHeader: {
    gap: spacing[1],
    paddingHorizontal: spacing[4],
    paddingTop: spacing[2],
    paddingBottom: spacing[2],
  },
  sectionTitle: {
    color: colors.greenDark,
    fontFamily: fonts.bodySemibold,
    fontSize: fontSizes.md,
    lineHeight: bodyLineHeight(fontSizes.md),
  },
  header: {
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingBottom: spacing[4],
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
