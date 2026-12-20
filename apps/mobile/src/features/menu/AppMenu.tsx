import Ionicons from "@expo/vector-icons/Ionicons";
import { usePathname, useRouter } from "expo-router";
import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAbility, useLogout, useMe } from "../../api/auth";
import { Button } from "../../components/Button";
import { LanguageSwitcher } from "../../components/LanguageSwitcher";
import { useMessages, type MessageKey } from "../../lib/messages";
import {
  bodyLineHeight,
  borders,
  colors,
  fonts,
  fontSizes,
  headingLineHeight,
  iconSize,
  menuMaxWidth,
  minTouchSize,
  radii,
  shadows,
  spacing,
} from "../../theme/tokens";

const SECTIONS = [
  { href: "/", label: "menu.home", subject: null },
  { href: "/members", label: "home.members", subject: "Member" },
  { href: "/groups", label: "home.groups", subject: "Group" },
  { href: "/subscriptions", label: "home.subscriptions", subject: "Subscription" },
] as const satisfies readonly { href: string; label: MessageKey; subject: string | null }[];

type SectionHref = (typeof SECTIONS)[number]["href"];

const isActive = (href: SectionHref, pathname: string): boolean =>
  href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

// The header's menu button and the panel it opens: every section the role may
// see, the language, and log out, reachable from any screen.
export const AppMenu = () => {
  const { t } = useMessages();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const ability = useAbility();
  const me = useMe();
  const logout = useLogout();
  const [open, setOpen] = useState(false);

  const openSection = (href: SectionHref) => {
    setOpen(false);
    if (href === pathname) {
      return;
    }
    // Back to the start screen first, so a section never stacks on top of another.
    if (router.canDismiss()) {
      router.dismissAll();
    }
    if (href !== "/") {
      router.push(href);
    }
  };

  const openChangePassword = () => {
    setOpen(false);
    router.push("/account/password");
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t("menu.open")}
        style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
      >
        <Ionicons name="menu" size={iconSize} color={colors.greenDark} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.fill}>
          <Pressable
            onPress={() => setOpen(false)}
            accessibilityRole="button"
            accessibilityLabel={t("menu.close")}
            style={styles.backdrop}
          />
          <View
            accessibilityViewIsModal
            style={[
              styles.panel,
              { paddingTop: insets.top + spacing[2], paddingBottom: insets.bottom + spacing[4], paddingRight: insets.right + spacing[4] },
            ]}
          >
            <View style={styles.top}>
              <Text accessibilityRole="header" style={styles.title}>
                {t("menu.title")}
              </Text>
              <Pressable
                onPress={() => setOpen(false)}
                accessibilityRole="button"
                accessibilityLabel={t("menu.close")}
                style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
              >
                <Ionicons name="close" size={iconSize} color={colors.greenDark} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.content}>
              <View style={styles.links}>
                {SECTIONS.filter((section) => section.subject === null || ability.can("read", section.subject)).map(
                  (section) => {
                    const active = isActive(section.href, pathname);
                    return (
                      <Pressable
                        key={section.href}
                        onPress={() => openSection(section.href)}
                        accessibilityRole="link"
                        accessibilityState={{ selected: active }}
                        style={({ pressed }) => [styles.link, active ? styles.linkActive : pressed && styles.pressed]}
                      >
                        <Text style={[styles.linkLabel, active && styles.linkLabelActive]}>{t(section.label)}</Text>
                      </Pressable>
                    );
                  },
                )}
              </View>
              <View style={styles.footer}>
                {me.data ? (
                  <Text style={styles.account}>
                    {t("home.loggedInAs", { name: `${me.data.name} ${me.data.surname}` })}
                  </Text>
                ) : null}
                <LanguageSwitcher />
                <Button label={t("menu.changePassword")} variant="secondary" onPress={openChangePassword} />
                <Button
                  label={t("home.logout")}
                  variant="secondary"
                  onPress={() => logout.mutate()}
                  pending={logout.isPending}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.backdrop,
  },
  panel: {
    width: "80%",
    maxWidth: menuMaxWidth,
    paddingLeft: spacing[4],
    backgroundColor: colors.beige10,
    borderLeftWidth: borders.width,
    borderColor: colors.greenDark30,
    ...shadows.overlay,
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[2],
  },
  title: {
    flexShrink: 1,
    color: colors.greenDark,
    fontFamily: fonts.displayBlack,
    fontSize: fontSizes.lg,
    lineHeight: headingLineHeight(fontSizes.lg),
  },
  iconButton: {
    width: minTouchSize,
    height: minTouchSize,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.pill,
  },
  pressed: {
    backgroundColor: colors.greenLight30,
  },
  content: {
    flexGrow: 1,
    gap: spacing[6],
    paddingTop: spacing[4],
  },
  links: {
    gap: spacing[2],
  },
  link: {
    minHeight: minTouchSize,
    justifyContent: "center",
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    borderRadius: radii.pill,
  },
  linkActive: {
    backgroundColor: colors.greenDark,
  },
  linkLabel: {
    color: colors.greenDark,
    fontFamily: fonts.bodySemibold,
    fontSize: fontSizes.md,
    lineHeight: bodyLineHeight(fontSizes.md),
  },
  linkLabelActive: {
    color: colors.beige10,
  },
  account: {
    color: colors.greenDark,
    fontFamily: fonts.bodyRegular,
    fontSize: fontSizes.sm,
    lineHeight: bodyLineHeight(fontSizes.sm),
    textAlign: "center",
  },
  footer: {
    gap: spacing[4],
    marginTop: "auto",
  },
});
