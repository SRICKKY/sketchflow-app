import { Mail } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import {
  acceptMyInvitation,
  ApiError,
  listMyInvitations,
  resendMyInvitation,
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

/** Where each invitation is: joining, or (unverified email) its email resent. */
type ItemState =
  | { kind: "idle" }
  | { kind: "joining" }
  | { kind: "needs-email"; message: string }
  | { kind: "sending" }
  | { kind: "sent" }
  | { kind: "error"; message: string };

type Props = {
  /** Called after joining, e.g. to close the switcher. */
  onJoined?: () => void;
  /** Shown when there are no invitations; nothing is shown without it. */
  emptyText?: string;
  /** Changing it loads the invitations again. */
  reloadKey?: number;
  /** A heading over the list, shown only when there are invitations. */
  title?: string;
};

/** Invitations sent to the user's email, each with a button to join. */
export function InvitationList({
  onJoined,
  emptyText,
  reloadKey = 0,
  title,
}: Props) {
  const { colors } = useTheme();
  const { switchWorkspace } = useWorkspace();
  const [loaded, setLoaded] = useState<{
    key: number;
    items: PendingInvitation[];
    error: string | null;
  } | null>(null);
  const [states, setStates] = useState<Record<string, ItemState>>({});
  const setState = (id: string, state: ItemState) =>
    setStates((current) => ({ ...current, [id]: state }));
  const busy = Object.values(states).some(
    (state) => state.kind === "joining" || state.kind === "sending",
  );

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

  const join = async (invitation: PendingInvitation) => {
    setState(invitation.id, { kind: "joining" });
    try {
      const workspaceId = await acceptMyInvitation(invitation.id);
      await switchWorkspace(workspaceId);
      setState(invitation.id, { kind: "idle" });
      onJoined?.();
    } catch (error) {
      const message = userFacingErrorMessage(
        error,
        "We couldn't join the workspace. Please try again.",
      );
      // 403: the account's email isn't verified, so joining goes through
      // the invitation email instead.
      setState(
        invitation.id,
        error instanceof ApiError && error.status === 403
          ? { kind: "needs-email", message }
          : { kind: "error", message },
      );
    }
  };

  const resend = async (invitation: PendingInvitation) => {
    setState(invitation.id, { kind: "sending" });
    try {
      await resendMyInvitation(invitation.id);
      setState(invitation.id, { kind: "sent" });
    } catch (error) {
      setState(invitation.id, {
        kind: "needs-email",
        message: userFacingErrorMessage(
          error,
          "We couldn't send the email. Please try again.",
        ),
      });
    }
  };

  if (!loaded || loaded.key !== reloadKey) {
    return <ActivityIndicator style={styles.loading} />;
  }
  if (loaded.error) return <Text tone="error">{loaded.error}</Text>;
  if (loaded.items.length === 0) {
    return emptyText ? (
      <Text tone="secondary" style={styles.center}>
        {emptyText}
      </Text>
    ) : null;
  }

  return (
    <View style={styles.list}>
      {title ? (
        <Text variant="headline" weight="semibold" accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {loaded.items.map((invitation) => {
        const state = states[invitation.id] ?? { kind: "idle" };
        const viaEmail =
          state.kind === "needs-email" ||
          state.kind === "sending" ||
          state.kind === "sent";
        const note =
          state.kind === "needs-email" || state.kind === "error"
            ? state.message
            : state.kind === "sent"
              ? "We sent you a new invitation email. Open its link to join, then come back here."
              : null;
        return (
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
              {note ? (
                <Text
                  variant="caption1"
                  tone={state.kind === "sent" ? "accent" : "error"}
                  accessibilityLiveRegion="polite"
                >
                  {note}
                </Text>
              ) : null}
            </View>
            {viaEmail ? (
              <Button
                label={
                  state.kind === "sent" ? "Email sent" : "Email me the link"
                }
                size="small"
                variant="secondary"
                loading={state.kind === "sending"}
                disabled={
                  state.kind === "sent" || (busy && state.kind !== "sending")
                }
                onPress={() => resend(invitation)}
              />
            ) : (
              <Button
                label="Join"
                size="small"
                loading={state.kind === "joining"}
                disabled={busy && state.kind !== "joining"}
                onPress={() => join(invitation)}
                accessibilityLabel={`Join ${invitation.workspaceName}`}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: space(4) },
  center: { textAlign: "center" },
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
