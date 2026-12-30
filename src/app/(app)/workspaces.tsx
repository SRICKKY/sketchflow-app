import { useRouter } from "expo-router";
import { Check } from "lucide-react-native";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { userFacingErrorMessage, type WorkspaceSummary } from "@/api";
import { Chip, radius, space, Text, useTheme } from "@/ui";
import { InvitationList, useWorkspace } from "@/workspace";

const ROLE_NAMES: Record<WorkspaceSummary["role"], string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  MEMBER: "Member",
  GUEST: "Guest",
};

/** The workspace switcher, opened from the board list's title. */
export default function WorkspacesScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { dashboard, switchWorkspace } = useWorkspace();
  const [switching, setSwitching] = useState<string | null>(null);
  const activeId = dashboard?.activeWorkspace.id;

  const choose = async (workspace: WorkspaceSummary) => {
    if (workspace.id === activeId) {
      router.back();
      return;
    }
    setSwitching(workspace.id);
    try {
      await switchWorkspace(workspace.id);
      router.back();
    } catch (error) {
      Alert.alert(
        "Something went wrong",
        userFacingErrorMessage(
          error,
          "We couldn't switch workspace. Please try again.",
        ),
      );
    } finally {
      setSwitching(null);
    }
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.backgroundFull }}
      contentContainerStyle={styles.content}
    >
      <Text variant="title3" weight="semibold" accessibilityRole="header">
        Workspaces
      </Text>
      <View style={styles.list}>
        {(dashboard?.workspaces ?? []).map((workspace) => {
          const active = workspace.id === activeId;
          const suspended = workspace.seatStatus === "SUSPENDED_BY_PLAN";
          return (
            <Pressable
              key={workspace.id}
              onPress={() => choose(workspace)}
              disabled={switching !== null}
              accessibilityRole="button"
              accessibilityState={{
                selected: active,
                busy: switching === workspace.id,
              }}
              accessibilityLabel={`${workspace.name}, ${ROLE_NAMES[workspace.role]}, ${workspace.isPro ? "Pro" : "Free"}`}
              style={({ pressed }) => [
                styles.row,
                {
                  borderColor: active ? colors.accent : colors.borderDefault,
                  backgroundColor: pressed
                    ? colors.backgroundSecondary
                    : colors.backgroundPrimary,
                  opacity: switching && switching !== workspace.id ? 0.5 : 1,
                },
              ]}
            >
              <View style={styles.text}>
                <Text weight="semibold" numberOfLines={1}>
                  {workspace.name}
                </Text>
                <Text variant="caption1" tone="secondary">
                  {ROLE_NAMES[workspace.role]}
                  {suspended ? ", seat paused on the Free plan" : ""}
                </Text>
              </View>
              <Chip
                label={workspace.isPro ? "Pro" : "Free"}
                tone={workspace.isPro ? "accent" : "neutral"}
              />
              <View style={styles.check}>
                {active ? <Check size={20} color={colors.accent} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <InvitationList title="Invitations" onJoined={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space(5), gap: space(4) },
  list: { gap: space(2) },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    paddingVertical: space(3),
    paddingLeft: space(4),
    paddingRight: space(2),
    borderRadius: radius["2xl"],
    borderWidth: 1,
  },
  text: { flex: 1, gap: space(0.5) },
  check: { width: 24, alignItems: "center" },
});
