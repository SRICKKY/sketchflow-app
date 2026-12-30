import { LogOut, RefreshCw } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useSession } from "@/auth";
import { Button, LogoMark, space, Text, useTheme } from "@/ui";

import { InvitationList } from "./InvitationList";
import { useWorkspace } from "./WorkspaceProvider";

/**
 * Shown when the account belongs to no workspace. Boards live in
 * workspaces, and new ones start on a paid plan the app doesn't sell, so
 * the way in here is an invitation.
 */
export function NoWorkspace() {
  const { colors } = useTheme();
  const { signOut } = useSession();
  const { refresh } = useWorkspace();
  const [reloadKey, setReloadKey] = useState(0);
  const [checking, setChecking] = useState(false);

  const checkAgain = async () => {
    setChecking(true);
    setReloadKey((key) => key + 1);
    await refresh();
    setChecking(false);
  };

  return (
    <SafeAreaView
      style={[styles.flex, { backgroundColor: colors.backgroundFull }]}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <LogoMark size={44} />
          <Text
            variant="title1"
            weight="semibold"
            accessibilityRole="header"
            style={styles.center}
          >
            Join a workspace
          </Text>
          <Text tone="secondary" style={styles.center}>
            Boards live in workspaces. When someone invites you to theirs, the
            invitation appears here.
          </Text>
        </View>
        <InvitationList
          reloadKey={reloadKey}
          emptyText="You have no invitations yet."
        />
        <View style={styles.buttons}>
          <Button
            label="Check again"
            variant="secondary"
            icon={RefreshCw}
            loading={checking}
            onPress={checkAgain}
          />
          <Button
            label="Sign out"
            variant="ghost"
            icon={LogOut}
            onPress={signOut}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    padding: space(6),
    gap: space(6),
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
  },
  header: { gap: space(2), alignItems: "center" },
  center: { textAlign: "center" },
  buttons: { gap: space(2) },
});
