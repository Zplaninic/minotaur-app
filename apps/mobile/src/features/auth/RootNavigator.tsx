import { toErrorCode } from "@repo/shared/client";
import { Stack } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useAbility, useMe } from "../../api/auth";
import { Button } from "../../components/Button";
import { Logo } from "../../components/Logo";
import { Screen } from "../../components/Screen";
import { useMessages } from "../../lib/messages";
import { AppMenu } from "../menu/AppMenu";
import { bodyLineHeight, colors, fonts, fontSizes, headingLineHeight, spacing } from "../../theme/tokens";

// Shows the login screen when logged out and the app screens when logged in.
// Protected screens cannot be opened without a login, not even by a link,
// and screens the member's role does not allow cannot be opened either.
export const RootNavigator = () => {
  const { errorMessage, t } = useMessages();
  const baseHeader = {
    headerShown: true,
    headerTintColor: colors.greenDark,
    headerStyle: { backgroundColor: colors.beige10 },
    headerTitleStyle: { fontFamily: fonts.displayBlack },
    headerBackButtonDisplayMode: "minimal",
  } as const;
  // Screens carry the menu. Forms keep the logo instead, so a half-filled
  // form is only left through its back button.
  const headerOptions = { ...baseHeader, headerRight: () => <AppMenu /> } as const;
  const formOptions = {
    ...baseHeader,
    presentation: "modal",
    headerRight: () => <Logo variant="app" label={t("app.name")} compact />,
  } as const;
  const me = useMe();
  const ability = useAbility();

  if (me.isPending) {
    return (
      <View style={styles.center} accessibilityLiveRegion="polite">
        <ActivityIndicator color={colors.greenDark} />
        <Text style={styles.text}>{t("auth.checking")}</Text>
      </View>
    );
  }
  if (me.isError) {
    const code = toErrorCode(me.error);
    return (
      <Screen>
        <View style={styles.state} accessibilityLiveRegion="polite">
          {code === "NETWORK_ERROR" ? (
            <Text accessibilityRole="header" style={styles.title}>
              {t("auth.offlineTitle")}
            </Text>
          ) : null}
          <Text style={styles.text}>{errorMessage(code)}</Text>
          <Button label={t("common.retry")} variant="secondary" onPress={() => void me.refetch()} />
        </View>
      </Screen>
    );
  }

  const loggedIn = me.data !== null;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={loggedIn}>
        <Stack.Screen
          name="index"
          options={{
            ...headerOptions,
            title: t("menu.home"),
            headerTitle: () => <Logo variant="app" label={t("app.name")} isHeader compact />,
          }}
        />
        <Stack.Screen name="members/index" options={{ ...headerOptions, title: t("members.title") }} />
        <Stack.Screen
          name="members/new"
          options={{ ...formOptions, title: t("memberForm.title") }}
        />
        <Stack.Screen name="members/[id]/index" options={{ ...headerOptions, title: t("member.title") }} />
        <Stack.Screen
          name="members/[id]/edit"
          options={{ ...formOptions, title: t("memberForm.editTitle") }}
        />
        <Stack.Screen name="groups/index" options={{ ...headerOptions, title: t("groups.title") }} />
        <Stack.Screen
          name="groups/new"
          options={{ ...formOptions, title: t("groupForm.title") }}
        />
        <Stack.Screen name="groups/[id]/index" options={{ ...headerOptions, title: t("group.title") }} />
        <Stack.Screen name="groups/[id]/attendance" options={{ ...headerOptions, title: t("attendance.title") }} />
        <Stack.Screen
          name="groups/[id]/add-month-member"
          options={{ ...formOptions, title: t("monthMemberForm.title") }}
        />
        <Stack.Screen
          name="groups/[id]/new-month-member"
          options={{ ...formOptions, title: t("memberForm.title") }}
        />
        <Stack.Screen
          name="groups/[id]/add-member"
          options={{ ...formOptions, title: t("groupMemberForm.title") }}
        />
        <Stack.Screen
          name="groups/[id]/member-subscription"
          options={{ ...formOptions, title: t("monthSubscriptionForm.title") }}
        />
        <Stack.Screen
          name="account/password"
          options={{ ...formOptions, title: t("passwordForm.title") }}
        />
        <Stack.Protected guard={ability.can("read", "Subscription")}>
          <Stack.Screen name="subscriptions/index" options={{ ...headerOptions, title: t("subscriptions.title") }} />
          <Stack.Screen name="subscriptions/payments" options={{ ...headerOptions, title: t("payments.title") }} />
          <Stack.Screen
            name="subscriptions/new"
            options={{ ...formOptions, title: t("subscriptionForm.title") }}
          />
          <Stack.Screen
            name="subscriptions/[id]/edit"
            options={{ ...formOptions, title: t("subscriptionForm.editTitle") }}
          />
        </Stack.Protected>
      </Stack.Protected>
      <Stack.Protected guard={!loggedIn}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
};

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing[3],
    backgroundColor: colors.beige40,
  },
  state: {
    gap: spacing[3],
    alignItems: "flex-start",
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
});
