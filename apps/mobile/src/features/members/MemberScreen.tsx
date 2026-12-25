import { ageOn, toErrorCode } from "@repo/shared/client";
import { useRouter } from "expo-router";
import { useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAbility } from "../../api/auth";
import { useMember, useMemberHistory } from "../../api/members";
import { Button } from "../../components/Button";
import { NewBadge } from "../../components/NewBadge";
import { SkeletonList } from "../../components/SkeletonList";
import { formatCalendarDate, formatNumber, formatPersonName, joinDetails } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import { useManualRefresh } from "../../lib/useManualRefresh";
import {
  bodyLineHeight,
  colors,
  fonts,
  fontSizes,
  headingLineHeight,
  radii,
  shadows,
  spacing,
} from "../../theme/tokens";
import { groupSchedule, groupTrainer } from "../groups/groupName";
import { ContactLink } from "./ContactLink";
import { MemberMonthCard } from "./MemberMonthCard";

type MemberScreenProps = {
  memberId: string;
};

// One member: their details and guardians, their groups, and their months.
export const MemberScreen = ({ memberId }: MemberScreenProps) => {
  const { errorMessage, t } = useMessages();
  const router = useRouter();
  const ability = useAbility();
  // Fixed for the life of the screen, so the age does not change while it is open.
  const [today] = useState(() => new Date());
  const member = useMember(memberId);
  const history = useMemberHistory(memberId);
  const refetchAll = () => Promise.all([member.refetch(), history.refetch()]);
  const { refreshing, onRefresh } = useManualRefresh(refetchAll);

  if (member.isPending || history.isPending) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["right", "bottom", "left"]}>
        <View style={styles.skeleton}>
          <SkeletonList label={t("member.loading")} />
        </View>
      </SafeAreaView>
    );
  }
  if (member.isError || history.isError) {
    const code = toErrorCode(member.error ?? history.error);
    return (
      <SafeAreaView style={styles.safeArea} edges={["right", "bottom", "left"]}>
        <View style={styles.state} accessibilityLiveRegion="polite">
          {code === "NETWORK_ERROR" ? (
            <Text accessibilityRole="header" style={styles.title}>
              {t("members.offlineTitle")}
            </Text>
          ) : null}
          <Text style={styles.text}>{errorMessage(code)}</Text>
          <Button label={t("common.retry")} variant="secondary" onPress={() => void refetchAll()} />
        </View>
      </SafeAreaView>
    );
  }

  const { birthday, email, phone, guardians, taxNumber } = member.data;

  return (
    <SafeAreaView style={styles.safeArea} edges={["right", "bottom", "left"]}>
      <FlatList
        data={history.data.months}
        keyExtractor={(month) => month.month}
        renderItem={({ item }) => <MemberMonthCard month={item} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.nameLine}>
              <Text accessibilityRole="header" style={styles.title}>
                {formatPersonName(member.data)}
              </Text>
              {member.data.user?.role === "trainer" ? <Text style={styles.label}>{t("members.trainerLabel")}</Text> : null}
              {member.data.isNew ? <NewBadge /> : null}
            </View>
            <View style={styles.card}>
              {birthday ? (
                <Text style={styles.text}>
                  {t("member.birthdayWithAge", {
                    date: formatCalendarDate(birthday),
                    age: formatNumber(ageOn(birthday, today)),
                  })}
                </Text>
              ) : null}
              {taxNumber ? <Text style={styles.text}>{t("member.taxNumber", { taxNumber })}</Text> : null}
              {email ? (
                <ContactLink scheme="mailto" value={email} label={t("member.emailLabel", { email })} />
              ) : null}
              {phone ? <ContactLink scheme="tel" value={phone} label={t("member.phoneLabel", { phone })} /> : null}
              {!birthday && !taxNumber && !email && !phone ? (
                <Text style={styles.text}>{t("member.detailsEmpty")}</Text>
              ) : null}
            </View>

            <Text accessibilityRole="header" style={styles.subtitle}>
              {t("members.guardians")}
            </Text>
            {guardians.length === 0 ? <Text style={styles.text}>{t("member.guardiansEmpty")}</Text> : null}
            {guardians.map((guardian) => (
              <View key={guardian.id} style={styles.card}>
                <Text style={styles.cardTitle}>{formatPersonName(guardian)}</Text>
                {guardian.email ? (
                  <ContactLink
                    scheme="mailto"
                    value={guardian.email}
                    label={t("member.emailLabel", { email: guardian.email })}
                  />
                ) : null}
                {guardian.phone ? (
                  <ContactLink
                    scheme="tel"
                    value={guardian.phone}
                    label={t("member.phoneLabel", { phone: guardian.phone })}
                  />
                ) : null}
              </View>
            ))}

            <Text accessibilityRole="header" style={styles.subtitle}>
              {t("member.groups")}
            </Text>
            {history.data.groups.length === 0 ? <Text style={styles.text}>{t("member.groupsEmpty")}</Text> : null}
            {history.data.groups.map((group) => (
              <Button
                key={group.id}
                label={joinDetails([groupSchedule(group, t), groupTrainer(group, t)])}
                variant="secondary"
                onPress={() => router.push({ pathname: "/groups/[id]", params: { id: group.id } })}
              />
            ))}

            <Text accessibilityRole="header" style={styles.subtitle}>
              {t("member.months.title")}
            </Text>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.state}>
            <Text style={styles.text}>{t("member.months.empty")}</Text>
          </View>
        }
        ListFooterComponent={
          ability.can("update", "Member") ? (
            <View style={styles.footer}>
              <Button
                label={t("member.edit")}
                variant="secondary"
                onPress={() => router.push({ pathname: "/members/[id]/edit", params: { id: memberId } })}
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
  footer: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[6],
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
  card: {
    gap: spacing[1],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderRadius: radii.lg,
    ...shadows.raised,
    backgroundColor: colors.beige10,
  },
  cardTitle: {
    color: colors.greenDark,
    fontFamily: fonts.bodySemibold,
    fontSize: fontSizes.md,
    lineHeight: bodyLineHeight(fontSizes.md),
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
});
