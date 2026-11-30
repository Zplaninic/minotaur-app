import { useContext, useEffect, useRef, type ComponentRef } from "react";
import { StyleSheet, Text } from "react-native";
import { bodyLineHeight, colors, fonts, fontSizes, radii, spacing } from "../theme/tokens";
import { ErrorRegistryContext } from "./errorRegistry";

type FieldErrorProps = {
  error: string | undefined;
};

const Message = ({ error }: { error: string }) => {
  const registry = useContext(ErrorRegistryContext);
  const ref = useRef<ComponentRef<typeof Text>>(null);
  useEffect(() => {
    const node = ref.current;
    if (!registry || !node) {
      return;
    }
    registry.add(node);
    return () => {
      registry.delete(node);
    };
  }, [registry]);
  return (
    <Text ref={ref} style={styles.error} accessibilityLiveRegion="polite">
      {error}
    </Text>
  );
};

// Red on its own fails contrast for small text, so the message is green-dark on a red tint.
export const FieldError = ({ error }: FieldErrorProps) => (error ? <Message error={error} /> : null);

const styles = StyleSheet.create({
  error: {
    paddingHorizontal: spacing[2],
    paddingVertical: spacing[1],
    borderRadius: radii.sm,
    overflow: "hidden",
    backgroundColor: colors.red10,
    color: colors.greenDark,
    fontFamily: fonts.bodyRegular,
    fontSize: fontSizes.sm,
    lineHeight: bodyLineHeight(fontSizes.sm),
  },
});
