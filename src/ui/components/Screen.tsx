import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useTheme } from "../theme";
import { space } from "../tokens";

export type ScreenProps = {
  children: ReactNode;
  /** Scrolls the content; off for screens that manage their own lists. */
  scroll?: boolean;
  /** Which background: the page itself, or the grey "secondary" surface. */
  surface?: "full" | "secondary";
};

/** A screen with safe-area padding and the theme's background. */
export function Screen({
  children,
  scroll = true,
  surface = "full",
}: ScreenProps) {
  const { colors } = useTheme();
  const backgroundColor =
    surface === "secondary"
      ? colors.backgroundSecondary
      : colors.backgroundFull;
  return (
    <SafeAreaView style={[styles.flex, { backgroundColor }]}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, styles.content]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space(5), gap: space(4) },
});
