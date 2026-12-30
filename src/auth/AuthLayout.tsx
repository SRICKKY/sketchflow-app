import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LogoMark, space, Text, useTheme } from "@/ui";

type Props = {
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Links under the form, e.g. "Create an account". */
  footer?: ReactNode;
};

/** The frame of the sign-in screens: logo, heading, form, links. */
export function AuthLayout({ title, subtitle, children, footer }: Props) {
  const { colors } = useTheme();
  return (
    <SafeAreaView
      style={[styles.flex, { backgroundColor: colors.backgroundFull }]}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <LogoMark size={44} />
            <Text
              variant="title1"
              weight="semibold"
              accessibilityRole="header"
              style={styles.centered}
            >
              {title}
            </Text>
            {subtitle ? (
              <Text tone="secondary" style={styles.centered}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          <View style={styles.form}>{children}</View>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    padding: space(6),
    gap: space(8),
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
  },
  header: { gap: space(2), alignItems: "center" },
  centered: { textAlign: "center" },
  form: { gap: space(4) },
  footer: { gap: space(3), alignItems: "center" },
});
