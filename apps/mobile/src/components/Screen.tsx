import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { colors, spacing } from "../theme/tokens";
import { ErrorRegistryContext, type Measurable } from "./errorRegistry";

type ScreenProps = {
  children: ReactNode;
  // Below a navigation header the top inset is already taken care of.
  belowHeader?: boolean;
  // A form counts its refused saves here; each one scrolls to the first field error.
  failedSubmits?: number;
};

const allEdges: Edge[] = ["top", "right", "bottom", "left"];
const edgesBelowHeader: Edge[] = ["right", "bottom", "left"];

// Safe areas, keyboard avoidance and scrolling, so content stays reachable on
// small phones, with the keyboard open, and with large system font sizes.
export const Screen = ({ children, belowHeader = false, failedSubmits = 0 }: ScreenProps) => {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const [errors] = useState(() => new Set<Measurable>());

  useEffect(() => {
    const scroll = scrollRef.current;
    if (failedSubmits === 0 || !scroll || errors.size === 0) {
      return;
    }
    // The errors of this save are in the tree now; measure once they are laid out.
    const frame = requestAnimationFrame(() => {
      scroll.measureInWindow((_x, top, _width, height) => {
        let first = Infinity;
        let pending = errors.size;
        for (const error of errors) {
          error.measureInWindow((_errorX, y) => {
            first = Math.min(first, y);
            pending -= 1;
            if (pending === 0 && (first < top || first > top + height)) {
              // Half a screen above the message, so its field shows with it.
              scroll.scrollTo({ y: Math.max(0, offset.current + first - top - height / 2), animated: true });
            }
          });
        }
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [failedSubmits, errors]);

  return (
    <SafeAreaView style={styles.safeArea} edges={belowHeader ? edgesBelowHeader : allEdges}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          ref={scrollRef}
          onScroll={(event) => {
            offset.current = event.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <ErrorRegistryContext.Provider value={errors}>{children}</ErrorRegistryContext.Provider>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.beige40,
  },
  fill: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    gap: spacing[6],
    padding: spacing[4],
  },
});
