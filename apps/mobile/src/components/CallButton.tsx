import Ionicons from "@expo/vector-icons/Ionicons";
import { Linking, Pressable, StyleSheet } from "react-native";
import { borders, colors, iconSize, minTouchSize, spacing } from "../theme/tokens";

type CallButtonProps = {
  phone: string;
  // Says who is called, e.g. "Call Iva Horvat".
  label: string;
};

// Sits at the right edge of a row and opens the dialer with the number.
export const CallButton = ({ phone, label }: CallButtonProps) => (
  <Pressable
    onPress={() => void Linking.openURL(`tel:${phone}`)}
    accessibilityRole="link"
    accessibilityLabel={label}
    style={({ pressed }) => [styles.button, pressed && styles.pressed]}
  >
    <Ionicons name="call-outline" size={iconSize} color={colors.greenDark} />
  </Pressable>
);

const styles = StyleSheet.create({
  button: {
    minWidth: minTouchSize,
    minHeight: minTouchSize,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing[4],
    borderLeftWidth: borders.width,
    borderLeftColor: colors.greenDark20,
  },
  pressed: {
    backgroundColor: colors.greenLight30,
  },
});
