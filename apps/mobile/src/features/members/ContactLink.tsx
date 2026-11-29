import { Linking, Pressable, StyleSheet, Text } from "react-native";
import { bodyLineHeight, colors, fonts, fontSizes, minTouchSize } from "../../theme/tokens";

type ContactLinkProps = {
  // What a tap opens: "mailto:" writes an email, "tel:" starts a call.
  scheme: "mailto" | "tel";
  value: string;
  label: string;
};

// An email address or phone number that opens the mail app or the dialer.
export const ContactLink = ({ scheme, value, label }: ContactLinkProps) => (
  <Pressable
    accessibilityRole="link"
    accessibilityLabel={label}
    onPress={() => void Linking.openURL(`${scheme}:${value}`)}
    style={styles.link}
  >
    <Text style={styles.text}>{value}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  link: {
    minHeight: minTouchSize,
    justifyContent: "center",
    alignSelf: "flex-start",
  },
  text: {
    color: colors.greenDark,
    fontFamily: fonts.bodyRegular,
    fontSize: fontSizes.md,
    lineHeight: bodyLineHeight(fontSizes.md),
    textDecorationLine: "underline",
  },
});
