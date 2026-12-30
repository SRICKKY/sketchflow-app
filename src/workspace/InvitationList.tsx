import { Mail } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import {
  acceptMyInvitation,
  listMyInvitations,
  type PendingInvitation,
  userFacingErrorMessage,
} from "@/api";
import { Button, radius, space, Text, useTheme } from "@/ui";

import { useWorkspace } from "./WorkspaceProvider";

const ROLE_NAMES: Record<PendingInvitation["role"], string> = {
  OWNER: "an owner",
  ADMIN: "an admin",
  MEMBER: "a member",
  GUEST: "a guest",
};

type Props = {
  /** Called after joining, e.g. to close the switcher. */
  onJoined?: () => void;
  /** Shown when there are no invitations; nothing is shown without it. */
  emptyText?: string;
  /** Changing it loads the invitations again. */
  reloadKey?: number;
};

/** Invitations sent to the user's email, each with a button to join. */
export function InvitationList({ onJoined, emptyText, reloadKey = 0 }: Props) {
  const { colors } = useTheme();
  const { switchWorkspace } = useWorkspace();
  const [loaded, setLoaded] = useState<{
    key: number;
    items: PendingInvitation[];
    error: string | null;
  } | null>(null);
  const [joining, setJoining] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    listMyInvitations(controller.signal).then(
      (items) => {
        if (!controller.signal.aborted) {
          setLoaded({ key: reloadKey, items, error: null });
        }
      },
      (error) => {
        if (!controller.signal.aborted) {
          setLoaded({
            key: reloadKey,
            items: [],
            error: userFacingErrorMessage(
              error,
              "We couldn't load your invitations. Please try again.",
            ),
          });
        }
      },
    );
    return () => controller.abort();
  }, [reloadKey]);

  const join = useCallback(
    async (invitation: PendingInvitation) => {
      setJoining(invitation.id);
      setJoinError(null);
      try {
        const workspaceId = await acceptMyInvitation(invitation.id);
        await switchWorkspace(workspaceId);
        onJoined?.();
      } catch (error) {
        setJoinError(
          userFacingErrorMessage(
            error,
            "We couldn't join the workspace. Please try again.",
          ),
        );
      } finally {
        setJoining(null);
      }
    },
    [switchWorkspace, onJoined],
  );

  if (!loaded || loaded.key !== reloadKey) {
    return <ActivityIndicator style={styles.loading} />;
  }
  if (loaded.error) return <Text tone="error">{loaded.error}</Text>;
  if (loaded.items.length === 0) {
    return emptyText ? <Text tone="secondary">{emptyText}</Text> : null;
  }

  return (
    <View style={styles.list}>
      {joinError ? <Text tone="error">{joinError}</Text> : null}
      {loaded.items.map((invitation) => (
        <View
          key={invitation.id}
          style={[
            styles.row,
            {
              borderColor: colors.borderDefault,
              backgroundColor: colors.backgroundPrimary,
            },
          ]}
        >
          <View
            style={[styles.icon, { backgroundColor: colors.ghostBackground }]}
          >
            <Mail size={18} color={colors.ghostText} />
          </View>
          <View style={styles.text}>
            <Text weight="semibold" numberOfLines={1}>
              {invitation.workspaceName}
            </Text>
            <Text variant="caption1" tone="secondary" numberOfLines={2}>
              {invitation.inviterName
                ? `${invitation.inviterName} invited you as ${ROLE_NAMES[invitation.role]}`
                : `You're invited as ${ROLE_NAMES[invitation.role]}`}
            </Text>
          </View>
          <Button
            label="Join"
            size="small"
            loading={joining === invitation.id}
            disabled={joining !== null && joining !== invitation.id}
            onPress={() => join(invitation)}
            accessibilityLabel={`Join ${invitation.workspaceName}`}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: space(4) },
  list: { gap: space(2) },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    padding: space(3),
    borderRadius: radius["2xl"],
    borderWidth: StyleSheet.hairlineWidth,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, gap: space(0.5) },
});
