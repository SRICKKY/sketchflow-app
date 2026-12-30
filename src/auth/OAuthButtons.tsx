import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { userFacingErrorMessage } from "@/api";
import { Button, GitHubIcon, GoogleIcon, space, Text, useTheme } from "@/ui";

import {
  OAuthError,
  type OAuthProvider,
  providerName,
  signInWithProvider,
} from "./oauth";
import { useSession } from "./SessionProvider";

type Props = {
  mode: "login" | "register";
  /** Shows a failed sign-in in the form's message area. */
  onError: (message: string | null) => void;
};

/** "Continue with Google" and "Continue with GitHub", then an "or" rule. */
export function OAuthButtons({ mode, onError }: Props) {
  const { colors } = useTheme();
  const { completeSignIn } = useSession();
  const [busy, setBusy] = useState<OAuthProvider | null>(null);

  async function start(provider: OAuthProvider) {
    onError(null);
    setBusy(provider);
    try {
      const signedIn = await signInWithProvider(provider, mode);
      if (signedIn) {
        await completeSignIn(signedIn);
        return;
      }
    } catch (error) {
      onError(
        error instanceof OAuthError
          ? error.message
          : userFacingErrorMessage(
              error,
              `Could not sign in with ${providerName[provider]}. Please try again.`,
            ),
      );
    }
    setBusy(null);
  }

  return (
    <View style={styles.group}>
      <Button
        label="Continue with Google"
        variant="secondary"
        renderIcon={({ size }) => <GoogleIcon size={size} />}
        loading={busy === "google"}
        disabled={busy !== null && busy !== "google"}
        onPress={() => start("google")}
      />
      <Button
        label="Continue with GitHub"
        variant="secondary"
        renderIcon={({ size, color }) => (
          <GitHubIcon size={size} color={color} />
        )}
        loading={busy === "github"}
        disabled={busy !== null && busy !== "github"}
        onPress={() => start("github")}
      />
      <View style={styles.rule} accessibilityElementsHidden>
        <View style={[styles.line, { backgroundColor: colors.separator }]} />
        <Text variant="caption1" tone="secondary">
          or with email
        </Text>
        <View style={[styles.line, { backgroundColor: colors.separator }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space(3) },
  rule: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    marginTop: space(1),
  },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
});
